import { computeElapsedSeconds, computeRemainingSeconds, formatDuration } from '@/utils/time';

describe('formatDuration', () => {
  it('formatea mm:ss por debajo de una hora', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(5)).toBe('00:05');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(59 * 60 + 59)).toBe('59:59');
  });

  it('formatea h:mm:ss a partir de una hora', () => {
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(10 * 3600 + 1)).toBe('10:00:01');
  });

  it('trunca los decimales', () => {
    expect(formatDuration(59.9)).toBe('00:59');
  });

  it('trata negativos y no finitos como 0', () => {
    expect(formatDuration(-10)).toBe('00:00');
    expect(formatDuration(Number.NaN)).toBe('00:00');
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('00:00');
  });
});

describe('computeRemainingSeconds', () => {
  const now = 1_000_000;

  it('devuelve 0 si no hay descanso (endsAt null)', () => {
    expect(computeRemainingSeconds(null, now)).toBe(0);
  });

  it('redondea hacia arriba los segundos restantes', () => {
    expect(computeRemainingSeconds(now + 90_000, now)).toBe(90);
    expect(computeRemainingSeconds(now + 89_001, now)).toBe(90);
    expect(computeRemainingSeconds(now + 1, now)).toBe(1);
  });

  it('nunca es negativo', () => {
    expect(computeRemainingSeconds(now - 5_000, now)).toBe(0);
    expect(computeRemainingSeconds(now, now)).toBe(0);
  });
});

describe('computeElapsedSeconds', () => {
  const start = 1_000_000;

  it('redondea hacia abajo los segundos transcurridos', () => {
    expect(computeElapsedSeconds(start, start)).toBe(0);
    expect(computeElapsedSeconds(start, start + 999)).toBe(0);
    expect(computeElapsedSeconds(start, start + 61_500)).toBe(61);
  });

  it('nunca es negativo si el reloj va hacia atrás', () => {
    expect(computeElapsedSeconds(start, start - 10_000)).toBe(0);
  });
});
