import { Appearance } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { sqliteKvStorage } from '@/store/persistStorage';

/** Preferencia de apariencia elegida en Perfil. `system` sigue el modo del dispositivo. */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

export const THEME_PREFERENCE_LABELS: Record<ThemePreference, string> = {
  system: 'Sistema',
  light: 'Claro',
  dark: 'Oscuro',
};

export const THEME_STORE_PERSIST_KEY = 'repvault-theme';

export interface ThemeStoreState {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

export interface ThemeStoreOptions {
  storage?: StateStorage;
  /** Aplica la preferencia a la app (por defecto `Appearance.setColorScheme`). Inyectable en tests. */
  apply?: (preference: ThemePreference) => void;
}

function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/**
 * Fuerza claro/oscuro en toda la app o vuelve a seguir al sistema ('auto').
 * `useColorScheme` de React Native y las clases `dark:` de NativeWind reaccionan al cambio.
 * En Android requiere `userInterfaceStyle: 'automatic'` + `expo-system-ui` (ver docs/ARCHITECTURE.md §13).
 */
export function applyThemePreference(preference: ThemePreference): void {
  try {
    Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
  } catch (e) {
    console.warn('No se pudo aplicar el tema:', e);
  }
}

export function createThemeStore(options: ThemeStoreOptions = {}) {
  const apply = options.apply ?? applyThemePreference;
  return create<ThemeStoreState>()(
    persist(
      (set) => ({
        preference: 'system',
        setPreference: (preference) => {
          if (!isThemePreference(preference)) return;
          set({ preference });
          apply(preference);
        },
      }),
      {
        name: THEME_STORE_PERSIST_KEY,
        version: 1,
        storage: createJSONStorage(() => options.storage ?? sqliteKvStorage),
        partialize: (s) => ({ preference: s.preference }),
        merge: (persisted, current) => {
          const pref = (persisted as { preference?: unknown } | undefined)?.preference;
          return { ...current, preference: isThemePreference(pref) ? pref : current.preference };
        },
        // El almacenamiento es síncrono: se aplica antes del primer render y sin parpadeo.
        onRehydrateStorage: () => (state) => {
          if (state && state.preference !== 'system') apply(state.preference);
        },
      },
    ),
  );
}

export const useThemeStore = createThemeStore();
