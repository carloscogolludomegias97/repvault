import { matchesSearch, normalizeSearchText } from '@/utils/search';

describe('normalizeSearchText', () => {
  it('quita acentos y pasa a minúsculas', () => {
    expect(normalizeSearchText('Élite PRESS Ñandú')).toBe('elite press nandu');
  });
});

describe('matchesSearch', () => {
  it('coincide sin importar mayúsculas ni acentos', () => {
    expect(matchesSearch('Curl de bíceps en polea', 'BICEPS')).toBe(true);
    expect(matchesSearch('Élite de fuerza', 'élite')).toBe(true);
    expect(matchesSearch('Élite de fuerza', 'elite')).toBe(true);
  });

  it('trata % y _ como texto literal', () => {
    expect(matchesSearch('Remo 100% control', '100%')).toBe(true);
    expect(matchesSearch('Press banca', '%')).toBe(false);
    expect(matchesSearch('Press banca', '_')).toBe(false);
  });

  it('una búsqueda vacía o en blanco coincide con todo', () => {
    expect(matchesSearch('Press banca', undefined)).toBe(true);
    expect(matchesSearch('Press banca', '   ')).toBe(true);
  });
});
