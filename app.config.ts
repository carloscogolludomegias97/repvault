import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'RepVault',
  slug: 'repvault',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'repvault',
  // Claro/oscuro según el sistema (o la preferencia de Perfil). En Android lo aplica expo-system-ui.
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.repvault.app',
    buildNumber: '1',
  },
  android: {
    package: 'com.repvault.app',
    versionCode: 1,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: [],
  },
  web: {
    bundler: 'metro',
    output: 'server',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        resizeMode: 'contain',
        backgroundColor: '#ffffff',
        dark: {
          image: './assets/images/splash-icon.png',
          backgroundColor: '#000000',
        },
      },
    ],
    // Necesario para que `userInterfaceStyle: 'automatic'` funcione en Android (modo oscuro).
    // Ver docs/ARCHITECTURE.md §13.
    'expo-system-ui',
    'expo-sqlite',
  ],
  experiments: {
    typedRoutes: true,
  },
});
