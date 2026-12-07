import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { Text, View } from 'react-native';
import 'react-native-reanimated';
import '../global.css';

import { useColorScheme } from '@/components/useColorScheme';
import { APP_COLORS, navigationThemeFor } from '@/constants/theme';
import { useDatabaseMigrations } from '@/db/client';
import { seedIfEmpty, seedRoutinesIfEmpty } from '@/db/seed';
import { startHealthAutoSync } from '@/store/useHealthStore';
import { sqliteKvStorage } from '@/store/persistStorage';
// Importarlo aquí rehidrata y aplica la preferencia de tema (claro/oscuro) antes del primer render.
import '@/store/useThemeStore';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on a nested route keeps a back button present.
  anchor: '(tabs)',
};

// Datos iniciales: se ejecuta una única vez por arranque, justo después de migrar.
// `seedIfEmpty` es síncrono e idempotente (no inserta nada si ya hay ejercicios).
// Si falla, se registra el aviso y la app continúa con la biblioteca vacía.
// Rutinas de ejemplo: se siembran una única vez por instalación. La marca en el kv-store evita
// re-sembrar si el usuario borra todas sus rutinas a propósito (seedRoutinesIfEmpty solo mira la tabla).
const SEED_ROUTINES_FLAG_KEY = 'repvault-seed-routines-v1';

let seedAttempted = false;
function ensureSeeded(): true {
  if (!seedAttempted) {
    seedAttempted = true;
    try {
      seedIfEmpty();
      if (sqliteKvStorage.getItem(SEED_ROUTINES_FLAG_KEY) === null) {
        seedRoutinesIfEmpty();
        sqliteKvStorage.setItem(SEED_ROUTINES_FLAG_KEY, '1');
      }
    } catch (e) {
      console.warn('No se pudieron cargar los datos iniciales:', e);
    }
  }
  return true;
}

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../../assets/fonts/SpaceMono-Regular.ttf'),
  });

  const { success: migrated, error: migrationError } = useDatabaseMigrations();
  const seeded = migrated && ensureSeeded();

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  // La base de datos debe estar migrada y sembrada antes de mostrar cualquier pantalla.
  const ready = loaded && migrated && seeded;

  useEffect(() => {
    if (ready || migrationError) {
      SplashScreen.hideAsync();
    }
  }, [ready, migrationError]);

  // Sincronización con Salud (ver docs/ARCHITECTURE.md §12.5): solo con la BD lista.
  useEffect(() => {
    if (!ready) return;
    return startHealthAutoSync();
  }, [ready]);

  if (migrationError) {
    return (
      <View className="flex-1 items-center justify-center bg-white p-6 dark:bg-black">
        <Text className="text-center text-base text-red-600 dark:text-red-400">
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
  const theme = useMemo(() => navigationThemeFor(colorScheme), [colorScheme]);

  // Color de la vista raíz nativa (expo-system-ui): evita destellos blancos en modo oscuro
  // al abrir el teclado o durante las transiciones en Android.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(APP_COLORS[colorScheme].background).catch(() => {});
  }, [colorScheme]);

  return (
    <ThemeProvider value={theme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="exercise/new" options={{ title: 'Nuevo ejercicio' }} />
        <Stack.Screen name="exercise/[id]" options={{ title: 'Editar ejercicio' }} />
        <Stack.Screen
          name="workout/active"
          // Sin swipe-back para evitar salidas accidentales; el botón atrás sí minimiza (la sesión sigue persistida).
          options={{ title: 'Entrenamiento', gestureEnabled: false }}
        />
        <Stack.Screen name="workout/[id]" options={{ title: 'Sesión' }} />
        <Stack.Screen name="routine/new" options={{ title: 'Nueva rutina' }} />
        <Stack.Screen name="routine/[id]" options={{ title: 'Rutina' }} />
        <Stack.Screen name="routine/edit/[id]" options={{ title: 'Editar rutina' }} />
      </Stack>
    </ThemeProvider>
  );
}
