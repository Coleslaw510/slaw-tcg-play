# slaw-tcg-play

Public test build of [slaw-tcg](https://github.com/Coleslaw510/slaw-tcg) for opening on a computer without Tailscale.

This repository contains **compiled front-end assets only** (no source). Current test build: **v1.3.0** (branch `main`, commit 3c2f8cc). Play it at:

**https://coleslaw510.github.io/slaw-tcg-play/**

The source repo stays private. This site is a temporary public preview.

If a pack opening or the home screen looks stuck on an older version, refresh once or twice (or use a private window) so the service worker can pick up the new cache (`slaw-tcg-v1.3.0`). If you installed it as an app, close and reopen it after that refresh.


## Preview

`/preview/` is the same Pocket-style UI at https://coleslaw510.github.io/slaw-tcg-play/preview/ . It has no service worker. The root site is now this same redesign, with the service worker enabled.

## iPhone app (unsigned IPA)

`.github/workflows/ios-ipa.yml` builds an unsigned IPA on GitHub's macOS runners from this compiled site plus `ios-build/app-shell/` (the same build made with `npm run build:app`: relative paths, no service worker). Run it from the Actions tab or push an `ios-*` tag. Sign the IPA with Signulous before installing.
