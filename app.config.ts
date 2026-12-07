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
  },
  android: {
    package: 'com.repvault.app',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: [
      'android.permission.health.WRITE_EXERCISE',
      'android.permission.health.READ_EXERCISE',
      'android.permission.health.WRITE_TOTAL_CALORIES_BURNED',
      'android.permission.health.READ_WEIGHT',
    ],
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
    // Salud (Fase 4, docs/ARCHITECTURE.md §12.7). El plugin añade el entitlement
    // `com.apple.developer.healthkit` y las claves de Info.plist; `background: false` omite el
    // entitlement de background-delivery (no se usa).
    [
      '@kingstinct/react-native-healthkit',
      {
        background: false,
        NSHealthShareUsageDescription:
          'RepVault lee tu peso corporal para estimar las calorías de tus entrenamientos.',
        NSHealthUpdateUsageDescription:
          'RepVault guarda tus entrenamientos de fuerza y las calorías estimadas en la app Salud.',
      },
    ],
    // Manifest: intent-filter de justificación de permisos + activity-alias (Android 14+).
    // El módulo Expo autolinkeado de la librería registra el delegado de permisos y aporta <queries>.
    'react-native-health-connect',
    [
      'expo-build-properties',
      {
        android: { minSdkVersion: 26 },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
