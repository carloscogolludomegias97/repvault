import { fireEvent, render, screen } from '@testing-library/react-native';
import { Appearance } from 'react-native';

import { AppearanceSection } from '@/components/profile/AppearanceSection';
import { useThemeStore } from '@/store/useThemeStore';

describe('AppearanceSection', () => {
  let setColorScheme: jest.SpyInstance;

  beforeEach(() => {
    setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
    useThemeStore.setState({ preference: 'system' });
  });

  afterEach(() => jest.restoreAllMocks());

  it('muestra las tres opciones con "Sistema" seleccionada por defecto', async () => {
    await render(<AppearanceSection />);
    expect(screen.getByText('Apariencia')).toBeOnTheScreen();
    expect(screen.getByTestId('theme-option-system')).toBeSelected();
    expect(screen.getByTestId('theme-option-light')).not.toBeSelected();
    expect(screen.getByTestId('theme-option-dark')).not.toBeSelected();
  });

  it('elegir "Oscuro" fuerza el modo oscuro en la app', async () => {
    await render(<AppearanceSection />);
    await fireEvent.press(screen.getByTestId('theme-option-dark'));

    expect(useThemeStore.getState().preference).toBe('dark');
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');
    expect(screen.getByTestId('theme-option-dark')).toBeSelected();
  });

  it('volver a "Sistema" elimina el tema forzado', async () => {
    useThemeStore.setState({ preference: 'light' });
    await render(<AppearanceSection />);
    await fireEvent.press(screen.getByTestId('theme-option-system'));

    expect(setColorScheme).toHaveBeenLastCalledWith('auto');
  });
});
