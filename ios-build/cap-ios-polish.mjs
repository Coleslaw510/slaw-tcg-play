#!/usr/bin/env node
// Post-process the Capacitor iOS project after `cap add ios` / `cap sync ios`.
// Safe to run on Linux where no Xcode exists: it only edits committed files.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.cwd();
const iosDir = path.join(root, 'ios');
const appDir = path.join(iosDir, 'App', 'App');

if (!fs.existsSync(appDir)) {
  console.log('cap-ios-polish: ios/App/App not found, skipping (run npx cap add ios first)');
  process.exit(0);
}

const log = (msg) => console.log(`cap-ios-polish: ${msg}`);

// ---------------------------------------------------------------------------
// Version from package.json
// ---------------------------------------------------------------------------
let version = '1.2.11';
try {
  version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version || version;
} catch {
  /* keep default */
}
const pbxPath = path.join(iosDir, 'App', 'App.xcodeproj', 'project.pbxproj');
if (fs.existsSync(pbxPath)) {
  const pbx = fs
    .readFileSync(pbxPath, 'utf8')
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, 'CURRENT_PROJECT_VERSION = 1;');
  fs.writeFileSync(pbxPath, pbx);
  log(`set MARKETING_VERSION ${version}`);
}

// ---------------------------------------------------------------------------
// Info.plist: portrait only, light status bar on dark chrome
// ---------------------------------------------------------------------------
const plistPath = path.join(appDir, 'Info.plist');
if (fs.existsSync(plistPath)) {
  let plist = fs.readFileSync(plistPath, 'utf8');
  const portrait = '<array>\n        <string>UIInterfaceOrientationPortrait</string>\n    </array>';
  plist = plist.replace(
    /(<key>UISupportedInterfaceOrientations(?:~ipad)?<\/key>\s*)<array>[\s\S]*?<\/array>/g,
    `$1${portrait}`,
  );
  plist = plist.replace(
    /(<key>UIViewControllerBasedStatusBarAppearance<\/key>\s*)<true\/>/,
    '$1<false/>',
  );
  if (!plist.includes('<key>UIStatusBarStyle</key>')) {
    plist = plist.replace(
      /<\/dict>/,
      '        <key>UIStatusBarStyle</key>\n        <string>UIStatusBarStyleLightContent</string>\n</dict>',
    );
  }
  // Without a launch storyboard iOS falls back to a legacy 320x480 window and
  // letterboxes the app, which reads as "it does not fill the screen".
  const addKey = (key, value) => {
    if (plist.includes(`<key>${key}</key>`)) return;
    plist = plist.replace(/<\/dict>/, `        <key>${key}</key>\n        ${value}\n</dict>`);
  };
  addKey('UILaunchStoryboardName', '<string>LaunchScreen</string>');
  addKey('UIRequiresFullScreen', '<true/>');
  fs.writeFileSync(plistPath, plist);
  log('locked portrait orientation, light status bar and a full-screen window');
}

// ---------------------------------------------------------------------------
// Icon from public/icons
// ---------------------------------------------------------------------------
const iconSet = path.join(appDir, 'Assets.xcassets', 'AppIcon.appiconset');
if (fs.existsSync(iconSet)) {
  const source = [
    path.join(root, 'public', 'icons', 'icon-512.png'),
    path.join(root, 'public', 'icons', 'icon-maskable-512.png'),
    path.join(root, 'www', 'icons', 'icon-512.png'),
    path.join(root, 'www', 'icons', 'icon-maskable-512.png'),
    path.join(root, 'icons', 'icon-512.png'),
    path.join(root, 'icons', 'icon-maskable-512.png'),
  ].find((file) => fs.existsSync(file));
  if (source) {
    fs.copyFileSync(source, path.join(iconSet, 'AppIcon-512@2x.png'));
    log(`copied ${path.basename(source)} to AppIcon`);
  }
}

// ---------------------------------------------------------------------------
// Solid #070a13 splash
// ---------------------------------------------------------------------------
const SPLASH_RGB = [0x07, 0x0a, 0x13];

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0, 0);
  return Buffer.concat([length, body, crc]);
}

let crcTable = null;
function crc32(buffer) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function solidPng(size, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x += 1) {
    row[1 + x * 3] = rgb[0];
    row[2 + x * 3] = rgb[1];
    row[3 + x * 3] = rgb[2];
  }
  const raw = Buffer.alloc(row.length * size);
  for (let y = 0; y < size; y += 1) row.copy(raw, y * row.length);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const splashDir = path.join(appDir, 'Assets.xcassets', 'Splash.imageset');
if (fs.existsSync(splashDir)) {
  const png = solidPng(2732, SPLASH_RGB);
  for (const file of fs.readdirSync(splashDir)) {
    if (file.endsWith('.png')) fs.writeFileSync(path.join(splashDir, file), png);
  }
  log('wrote solid #070a13 splash');
}

// LaunchScreen background, so the splash flashes dark instead of white.
const launchPath = path.join(appDir, 'Base.lproj', 'LaunchScreen.storyboard');
if (fs.existsSync(launchPath)) {
  let storyboard = fs.readFileSync(launchPath, 'utf8');
  storyboard = storyboard.replace(
    /<color key="backgroundColor" systemColor="systemBackgroundColor"\/>/,
    '<color key="backgroundColor" red="0.027450980392156862" green="0.0392156862745098" blue="0.07450980392156863" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>',
  );
  fs.writeFileSync(launchPath, storyboard);
  log('set LaunchScreen background to #070a13');
}

log('done');
