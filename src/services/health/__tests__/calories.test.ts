import type { WorkoutSession } from '@/db/schema';
import {
  buildHealthWorkoutPayload,
  DEFAULT_BODY_WEIGHT_KG,
  estimateStrengthCaloriesKcal,
} from '@/services/health/calories';

function session(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: 's1',
    routineId: null,
    name: 'Pierna',
    startedAt: new Date('2026-01-01T10:00:00Z'),
    endedAt: new Date('2026-01-01T11:00:00Z'),
    durationSeconds: 3600,
    notes: null,
    syncedToHealth: false,
    ...overrides,
  };
}

describe('estimateStrengthCaloriesKcal', () => {
  it('aplica MET 5 × kg × horas', () => {
    expect(estimateStrengthCaloriesKcal(3600, 60)).toBe(300);
    expect(estimateStrengthCaloriesKcal(1800, 80)).toBe(200);
  });

  it('usa 70 kg si el peso es desconocido o inválido', () => {
    const expected = 5 * DEFAULT_BODY_WEIGHT_KG;
    expect(estimateStrengthCaloriesKcal(3600)).toBe(expected);
    expect(estimateStrengthCaloriesKcal(3600, null)).toBe(expected);
    expect(estimateStrengthCaloriesKcal(3600, 0)).toBe(expected);
    expect(estimateStrengthCaloriesKcal(3600, Number.NaN)).toBe(expected);
  });

  it('redondea y devuelve 0 para duraciones no positivas', () => {
    expect(estimateStrengthCaloriesKcal(100, 70)).toBe(10); // 9.72
    expect(estimateStrengthCaloriesKcal(0, 70)).toBe(0);
    expect(estimateStrengthCaloriesKcal(-5, 70)).toBe(0);
    expect(estimateStrengthCaloriesKcal(Number.NaN, 70)).toBe(0);
  });
});

describe('buildHealthWorkoutPayload', () => {
  it('construye el payload desde la fila', () => {
    expect(buildHealthWorkoutPayload(session(), 60)).toEqual({
      sessionId: 's1',
      name: 'Pierna',
      startedAt: new Date('2026-01-01T10:00:00Z'),
      endedAt: new Date('2026-01-01T11:00:00Z'),
      durationSeconds: 3600,
      estimatedCaloriesKcal: 300,
    });
  });

  it('calcula la duración si falta en la fila', () => {
    const p = buildHealthWorkoutPayload(session({ durationSeconds: null }));
    expect(p?.durationSeconds).toBe(3600);
  });

  it('devuelve null si la sesión no está terminada', () => {
    expect(buildHealthWorkoutPayload(session({ endedAt: null }))).toBeNull();
  });

  it('omite las calorías con duración 0 y no invierte el intervalo', () => {
    const p = buildHealthWorkoutPayload(
      session({ endedAt: new Date('2026-01-01T09:00:00Z'), durationSeconds: null }),
    );
    expect(p?.durationSeconds).toBe(0);
    expect(p?.endedAt).toEqual(p?.startedAt);
    expect(p).not.toHaveProperty('estimatedCaloriesKcal');
  });
});
