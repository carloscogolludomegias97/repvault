/* global jest */
// expo-sqlite es un módulo nativo y no funciona en Jest. Se sustituye por un stub
// para que importar `@/db/client` (p. ej. como valor por defecto de un repositorio)
// no rompa los tests. Los tests de datos deben inyectar `createTestDb().db`.
jest.mock('expo-sqlite', () => {
  const fail = () => {
    throw new Error(
      'expo-sqlite no está disponible en Jest: inyecta createTestDb().db (src/db/testing/createTestDb.ts).',
    );
  };
  return {
    openDatabaseSync: () => ({
      execSync: () => {},
      prepareSync: fail,
      runSync: fail,
      getAllSync: fail,
      getFirstSync: fail,
      withTransactionSync: fail,
      closeSync: () => {},
    }),
    addDatabaseChangeListener: () => ({ remove: () => {} }),
  };
});

// kv-store de expo-sqlite (persistencia de la sesión activa del Workout Player):
// en Jest se sustituye por un Map en memoria (uno por fichero de test). Los tests de
// store deben inyectar su propio `createMemoryStorage()` (src/store/persistStorage.ts).
jest.mock('expo-sqlite/kv-store', () => {
  const data = new Map();
  const storage = {
    getItemSync: (key) => (data.has(key) ? data.get(key) : null),
    setItemSync: (key, value) => {
      data.set(key, typeof value === 'function' ? value(data.get(key) ?? null) : value);
    },
    removeItemSync: (key) => data.delete(key),
    clearSync: () => {
      data.clear();
      return true;
    },
    getItem: async (key) => (data.has(key) ? data.get(key) : null),
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
  return { __esModule: true, default: storage, AsyncStorage: storage, Storage: storage };
});

// Salud (Fase 4): jest-expo resuelve con `haste.defaultPlatform = 'ios'`, así que
// `./platformService` apuntaría a `platformService.ios.ts` (HealthKit nativo). Se sustituye
// globalmente por el servicio nulo. Los tests de store inyectan su propio `HealthService`
// (`createHealthStore({ service })` o `setHealthServiceForTesting`).
jest.mock('./src/services/health/platformService', () => {
  const { unsupportedHealthService } = jest.requireActual('./src/services/health/unsupported');
  return { __esModule: true, platformHealthService: unsupportedHealthService };
});

// expo-system-ui (color de la vista raíz nativa): sin módulo nativo en Jest.
jest.mock('expo-system-ui', () => ({
  setBackgroundColorAsync: jest.fn(() => Promise.resolve()),
  getBackgroundColorAsync: jest.fn(() => Promise.resolve(null)),
}));

// Copia de seguridad: módulos nativos de Expo sin implementación en Jest.
jest.mock('expo-file-system', () => {
  class File {
    constructor(...parts) {
      this.uri = 'file:///mock/' + parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {}
    write() {}
    async text() {
      return '';
    }
  }
  return { File, Directory: class Directory {}, Paths: { cache: { uri: 'file:///mock/cache' }, document: { uri: 'file:///mock/doc' } } };
});

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  shareAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(() => Promise.resolve({ canceled: true, assets: null })),
}));
