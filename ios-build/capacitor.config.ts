import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.coleslaw.slawtcg',
  appName: 'Slaw TCG',
  webDir: 'dist',
  backgroundColor: '#070a13',
  ios: {
    contentInset: 'always',
  },
};

export default config;
