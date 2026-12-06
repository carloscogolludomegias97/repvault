import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import 'react-native-reanimated';
import '../global.css';

import { useColorScheme } from '@/components/useColorScheme';
import { useDatabaseMigrations } from '@/db/client';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on a nested route keeps a back button present.
  anchor: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../../assets/fonts/SpaceMono-Regular.ttf'),
  });

  const { success: migrated, error: migrationError } = useDatabaseMigrations();

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  // La base de datos debe estar migrada antes de mostrar cualquier pantalla.
  const ready = loaded && migrated;

  useEffect(() => {
    if (ready || migrationError) {
      SplashScreen.hideAsync();
    }
  }, [ready, migrationError]);

  // SEED: cuando exista el seeding inicial (Fase 1), ejecutarlo aquí tras `migrated`
  // y antes de poner `ready` a true (p. ej. un hook `useDatabaseSeed(migrated)`).

  if (migrationError) {
    return (
      <View className="flex-1 items-center justify-center bg-white p-6">
        <Text className="text-center text-base text-red-600">
          Error al preparar la base de datos: {migrationError.message}
        </Text>
      </View>
    );
  }

  if (!ready) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="exercise/new" options={{ title: 'Nuevo ejercicio' }} />
        <Stack.Screen name="exercise/[id]" options={{ title: 'Editar ejercicio' }} />
      </Stack>
    </ThemeProvider>
  );
}
