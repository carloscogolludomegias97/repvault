import {
  formatNumberInput,
  formatSessionDate,
  formatSetReference,
  formatVolumeKg,
  parseDecimalInput,
  parseIntegerInput,
} from '@/utils/format';

describe('parseDecimalInput', () => {
  it('acepta punto y coma decimal', () => {
    expect(parseDecimalInput('42.5')).toBe(42.5);
    expect(parseDecimalInput('42,5')).toBe(42.5);
    expect(parseDecimalInput('40')).toBe(40);
    expect(parseDecimalInput('0')).toBe(0);
  });

  it('ignora espacios alrededor', () => {
    expect(parseDecimalInput('  60,25 ')).toBe(60.25);
  });

  it('devuelve null si está vacío o solo tiene espacios', () => {
    expect(parseDecimalInput('')).toBeNull();
    expect(parseDecimalInput('   ')).toBeNull();
  });

  it('devuelve null para basura, negativos o varias comas', () => {
    expect(parseDecimalInput('abc')).toBeNull();
    expect(parseDecimalInput('12kg')).toBeNull();
    expect(parseDecimalInput('-5')).toBeNull();
    expect(parseDecimalInput('1,2,3')).toBeNull();
    expect(parseDecimalInput('Infinity')).toBeNull();
  });
});

describe('parseIntegerInput', () => {
  it('acepta enteros >= 0', () => {
    expect(parseIntegerInput('12')).toBe(12);
    expect(parseIntegerInput(' 0 ')).toBe(0);
  });

  it('rechaza decimales, negativos, vacíos y basura', () => {
    expect(parseIntegerInput('')).toBeNull();
    expect(parseIntegerInput('1.5')).toBeNull();
    expect(parseIntegerInput('1,5')).toBeNull();
    expect(parseIntegerInput('-2')).toBeNull();
    expect(parseIntegerInput('10 reps')).toBeNull();
  });
});

describe('formatNumberInput', () => {
  it('usa coma decimal y vacío para null', () => {
    expect(formatNumberInput(null)).toBe('');
    expect(formatNumberInput(40)).toBe('40');
    expect(formatNumberInput(42.5)).toBe('42,5');
  });

  it('redondea a dos decimales', () => {
    expect(formatNumberInput(12.345)).toBe('12,35');
  });
});

describe('formatSetReference', () => {
  it('formatea peso × reps', () => {
    expect(formatSetReference(40, 10)).toBe('40 kg × 10');
    expect(formatSetReference(42.5, 8)).toBe('42,5 kg × 8');
    expect(formatSetReference(0, 15)).toBe('0 kg × 15');
  });
});

describe('formatVolumeKg', () => {
  it('redondea y agrupa miles con separador español', () => {
    // es-ES (CLDR) no agrupa cifras de 4 dígitos; a partir de 5 sí usa punto de miles.
    expect(formatVolumeKg(1250)).toBe('1250 kg');
    expect(formatVolumeKg(12500.4)).toBe('12.500 kg');
    expect(formatVolumeKg(999.6)).toBe('1000 kg');
    expect(formatVolumeKg(0)).toBe('0 kg');
  });
});

describe('formatSessionDate', () => {
  it('formatea la fecha en español (2026-12-06 es domingo)', () => {
    // Mediodía local para que la zona horaria no cambie el día.
    expect(formatSessionDate(new Date(2026, 11, 6, 12, 0))).toBe('dom, 6 dic 2026');
  });
});
