import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';

/**
 * Colores base de la app (alineados con las clases de NativeWind usadas en las pantallas).
 * Fondo de pantalla: `bg-gray-100 dark:bg-black`; tarjetas y cabeceras: `bg-white dark:bg-gray-900`.
 */
export const APP_COLORS = {
  light: {
    background: '#f3f4f6', // gray-100
    card: '#ffffff',
    text: '#111827', // gray-900
    border: '#e5e7eb', // gray-200
    primary: '#4f46e5', // indigo-600
  },
  dark: {
    background: '#000000',
    card: '#111827', // gray-900
    text: '#f3f4f6', // gray-100
    border: '#1f2937', // gray-800
    primary: '#a5b4fc', // indigo-300
  },
} as const;

export type ResolvedColorScheme = keyof typeof APP_COLORS;

/** Tema de React Navigation (cabeceras, barra de pestañas y fondo entre transiciones). */
export function navigationThemeFor(scheme: ResolvedColorScheme): Theme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = APP_COLORS[scheme];
  return {
    ...base,
    colors: {
      ...base.colors,
      background: c.background,
      card: c.card,
      text: c.text,
      border: c.border,
      primary: c.primary,
    },
  };
}
