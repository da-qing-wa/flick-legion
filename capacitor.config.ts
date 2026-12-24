import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.daqingwa.flicklegion',
  appName: 'Flick Legion',
  webDir: 'dist',
  backgroundColor: '#3f9fe6',
  ios: {
    // The page handles the notch and rounded corners itself with safe-area insets, so the picture fills the screen
    contentInset: 'never',
    scrollEnabled: false,
  },
  android: {
    // What the build is made for. An older web view shows a page that says so, instead of nothing at all
    minWebViewVersion: 111,
  },
  server: { errorPath: 'old.html' },
};
export default config;
