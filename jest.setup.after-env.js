/* global jest */
// Se ejecuta después de instalar los globals de Jest (RNTL los necesita al cargarse).
// waitFor / findBy* esperan por defecto 1000 ms: insuficiente bajo carga de CPU.
const { configure } = require('@testing-library/react-native');

configure({ asyncUtilTimeout: 5000 });
