/**
 * Almacenamiento para `zustand/middleware` `persist`.
 *
 * - App: kv-store de expo-sqlite (incluido en `expo-sqlite`, sin dependencias nuevas).
 *   Se usan los métodos SÍNCRONOS: la sesión activa se rehidrata en la creación del
 *   store, antes del primer render, y cada escritura queda en disco al volver de `set()`.
 *   Vive en su propio fichero SQLite (`ExpoSQLiteStorage`), separado de `repvault.db`.
 * - Tests: `createMemoryStorage()`.
 */
import Storage from 'expo-sqlite/kv-store';
import type { StateStorage } from 'zustand/middleware';

export const sqliteKvStorage: StateStorage = {
  getItem: (name) => Storage.getItemSync(name),
  setItem: (name, value) => Storage.setItemSync(name, value),
  removeItem: (name) => {
    Storage.removeItemSync(name);
  },
};

export interface MemoryStorage extends StateStorage {
  /** Contenido actual, para aserciones en tests. */
  readonly data: Map<string, string>;
}

/** Almacenamiento síncrono en memoria (tests o fallback). */
export function createMemoryStorage(initial?: Record<string, string>): MemoryStorage {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    data,
    getItem: (name) => data.get(name) ?? null,
    setItem: (name, value) => {
      data.set(name, value);
    },
    removeItem: (name) => {
      data.delete(name);
    },
  };
}
