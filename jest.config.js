/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // `__mocks__` en raíz: mocks manuales de librerías nativas (salud) que Jest usa automáticamente.
  roots: ['<rootDir>/src', '<rootDir>/__mocks__'],
  setupFiles: ['<rootDir>/jest.setup.js'],
  // El primer render de pantalla transforma muchos módulos; con CPU cargada 5 s no bastan.
  testTimeout: 15000,
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
