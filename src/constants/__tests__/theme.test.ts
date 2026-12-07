import { APP_COLORS, navigationThemeFor } from '@/constants/theme';

describe('navigationThemeFor', () => {
  it('modo oscuro: tema oscuro con los colores de la app', () => {
    const theme = navigationThemeFor('dark');
    expect(theme.dark).toBe(true);
    expect(theme.colors.background).toBe(APP_COLORS.dark.background);
    expect(theme.colors.card).toBe(APP_COLORS.dark.card);
    expect(theme.colors.text).toBe(APP_COLORS.dark.text);
  });

  it('modo claro: tema claro con los colores de la app', () => {
    const theme = navigationThemeFor('light');
    expect(theme.dark).toBe(false);
    expect(theme.colors.background).toBe(APP_COLORS.light.background);
    expect(theme.colors.primary).toBe(APP_COLORS.light.primary);
  });
});
