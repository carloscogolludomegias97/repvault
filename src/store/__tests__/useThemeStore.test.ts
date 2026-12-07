import { Appearance } from 'react-native';

import { createMemoryStorage } from '@/store/persistStorage';
import {
  THEME_STORE_PERSIST_KEY,
  applyThemePreference,
  createThemeStore,
  type ThemePreference,
} from '@/store/useThemeStore';

const persisted = (preference: unknown) =>
  createMemoryStorage({ [THEME_STORE_PERSIST_KEY]: JSON.stringify({ state: { preference }, version: 1 }) });

describe('useThemeStore', () => {
  it('por defecto sigue al sistema y no fuerza ningún tema', () => {
    const apply = jest.fn();
    const store = createThemeStore({ storage: createMemoryStorage(), apply });
    expect(store.getState().preference).toBe('system');
    expect(apply).not.toHaveBeenCalled();
  });

  it('setPreference cambia, aplica y persiste la preferencia', () => {
    const apply = jest.fn();
    const storage = createMemoryStorage();
    const store = createThemeStore({ storage, apply });

    store.getState().setPreference('dark');

    expect(store.getState().preference).toBe('dark');
    expect(apply).toHaveBeenLastCalledWith('dark');
    expect(JSON.parse(storage.data.get(THEME_STORE_PERSIST_KEY)!).state).toEqual({ preference: 'dark' });
  });

  it('rehidrata y aplica la preferencia guardada al crearse', () => {
    const apply = jest.fn();
    const store = createThemeStore({ storage: persisted('light'), apply });
    expect(store.getState().preference).toBe('light');
    expect(apply).toHaveBeenCalledWith('light');
  });

  it('ignora un valor guardado no válido', () => {
    const apply = jest.fn();
    const store = createThemeStore({ storage: persisted('sepia'), apply });
    expect(store.getState().preference).toBe('system');
    expect(apply).not.toHaveBeenCalled();
  });

  it('ignora preferencias no válidas en setPreference', () => {
    const apply = jest.fn();
    const store = createThemeStore({ storage: createMemoryStorage(), apply });
    store.getState().setPreference('sepia' as ThemePreference);
    expect(store.getState().preference).toBe('system');
    expect(apply).not.toHaveBeenCalled();
  });
});

describe('applyThemePreference', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['dark', 'dark'],
    ['light', 'light'],
    ['system', 'auto'],
  ] as const)('%s → Appearance.setColorScheme(%s)', (preference, expected) => {
    const spy = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
    applyThemePreference(preference);
    expect(spy).toHaveBeenCalledWith(expected);
  });

  it('no lanza si el módulo nativo falla', () => {
    jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {
      throw new Error('boom');
    });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => applyThemePreference('dark')).not.toThrow();
  });
});
