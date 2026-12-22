import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.chainedup.game',
  appName: 'CHAINED UP!',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#020617',
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
