/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.after-env.js'],
  // Con más workers que núcleos reales, el primer render de cada suite (transformación
  // de Expo/NativeWind en frío) compite por CPU y supera los timeouts. 50% es estable.
  maxWorkers: '50%',
  // El primer test de cada suite de pantalla transforma muchos módulos: con caché fría y CPU
  // cargada, 15 s no bastaban (ver docs/ARCHITECTURE.md §9).
  testTimeout: 30000,
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
