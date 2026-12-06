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
