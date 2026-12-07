import type { ActiveExercise, ActiveSession, ActiveSet } from '@/types/workout';
import { setVolumeKg, summarizeActiveSession, toSaveWorkoutSessionInput } from '@/utils/workout';

const set = (overrides: Partial<ActiveSet> = {}): ActiveSet => ({
  id: 'set',
  weightKg: 40,
  reps: 10,
  rpe: null,
  completed: true,
  ...overrides,
});

const exercise = (exerciseId: string, sets: ActiveSet[], coachNotes: string | null = null): ActiveExercise => ({
  exerciseId,
  name: exerciseId,
  muscleGroup: 'legs',
  coachNotes,
  sets,
});

const session = (exercises: ActiveExercise[]): ActiveSession => ({
  id: 'session-1',
  name: 'Pierna',
  routineId: null,
  startedAt: 1_000_000,
  exercises,
});

describe('setVolumeKg', () => {
  it('multiplica peso por repeticiones', () => {
    expect(setVolumeKg(40, 10)).toBe(400);
  });

  it('trata null como 0', () => {
    expect(setVolumeKg(null, 10)).toBe(0);
    expect(setVolumeKg(40, null)).toBe(0);
    expect(setVolumeKg(null, null)).toBe(0);
  });

  it('peso corporal (0 kg) da volumen 0', () => {
    expect(setVolumeKg(0, 20)).toBe(0);
  });
});

describe('toSaveWorkoutSessionInput', () => {
  it('solo incluye series completadas con reps >= 1', () => {
    const input = toSaveWorkoutSessionInput(
      session([
        exercise('sq', [
          set({ id: 'a', completed: true, reps: 5 }),
          set({ id: 'b', completed: false, reps: 5 }),
          set({ id: 'c', completed: true, reps: 0 }),
          set({ id: 'd', completed: true, reps: null }),
        ]),
      ]),
      2_000_000,
    );

    expect(input.sets).toHaveLength(1);
    expect(input.sets[0]?.reps).toBe(5);
  });

  it('renumera setNumber 1..n por ejercicio sin huecos', () => {
    const input = toSaveWorkoutSessionInput(
      session([
        exercise('sq', [
          set({ completed: true }),
          set({ completed: false }),
          set({ completed: true }),
        ]),
      ]),
      2_000_000,
    );

    expect(input.sets.map((s) => s.setNumber)).toEqual([1, 2]);
  });

  it('convierte peso null en 0', () => {
    const input = toSaveWorkoutSessionInput(
      session([exercise('pu', [set({ weightKg: null, reps: 12 })])]),
      2_000_000,
    );
    expect(input.sets[0]?.weightKg).toBe(0);
  });

  it('exerciseOrder cuenta solo ejercicios con alguna serie guardada', () => {
    const input = toSaveWorkoutSessionInput(
      session([
        exercise('vacio', [set({ completed: false })]),
        exercise('press', [set({ completed: true })]),
        exercise('sin-series', []),
        exercise('remo', [set({ completed: true }), set({ completed: true })]),
      ]),
      2_000_000,
    );

    expect(input.sets.map((s) => [s.exerciseId, s.exerciseOrder, s.setNumber])).toEqual([
      ['press', 0, 1],
      ['remo', 1, 1],
      ['remo', 1, 2],
    ]);
  });

  it('recorta las notas y las guarda como null si quedan vacías', () => {
    const s = session([exercise('sq', [set()])]);
    expect(toSaveWorkoutSessionInput(s, 2_000_000, '  Buen día  ').notes).toBe('Buen día');
    expect(toSaveWorkoutSessionInput(s, 2_000_000, '   ').notes).toBeNull();
    expect(toSaveWorkoutSessionInput(s, 2_000_000, '').notes).toBeNull();
    expect(toSaveWorkoutSessionInput(s, 2_000_000).notes).toBeNull();
    expect(toSaveWorkoutSessionInput(s, 2_000_000, null).notes).toBeNull();
  });

  it('usa el id, nombre y rutina de la sesión y convierte los instantes a Date', () => {
    const input = toSaveWorkoutSessionInput(
      { ...session([exercise('sq', [set()])]), routineId: 'rutina-1' },
      2_000_000,
    );

    expect(input.id).toBe('session-1');
    expect(input.name).toBe('Pierna');
    expect(input.routineId).toBe('rutina-1');
    expect(input.startedAt).toEqual(new Date(1_000_000));
    expect(input.endedAt).toEqual(new Date(2_000_000));
  });

  it('nunca termina antes de empezar', () => {
    const input = toSaveWorkoutSessionInput(session([exercise('sq', [set()])]), 500);
    expect(input.endedAt.getTime()).toBe(1_000_000);
  });

  it('devuelve sets vacío si no hay series válidas (el llamador decide)', () => {
    const input = toSaveWorkoutSessionInput(session([exercise('sq', [set({ completed: false })])]), 2_000_000);
    expect(input.sets).toEqual([]);
  });
});

describe('summarizeActiveSession', () => {
  it('cuenta ejercicios, series válidas y volumen con el mismo criterio que el guardado', () => {
    const summary = summarizeActiveSession(
      session([
        exercise('sq', [
          set({ weightKg: 100, reps: 5 }),
          set({ weightKg: 100, reps: 5, completed: false }),
        ]),
        exercise('press', [set({ weightKg: 60, reps: 8 }), set({ weightKg: 60, reps: 0 })]),
        exercise('vacio', [set({ completed: false })]),
        exercise('pu', [set({ weightKg: null, reps: 15 })]),
      ]),
    );

    expect(summary).toEqual({
      exerciseCount: 3,
      completedSets: 3,
      totalVolumeKg: 500 + 480 + 0,
    });
  });

  it('sesión sin series completadas', () => {
    expect(summarizeActiveSession(session([]))).toEqual({
      exerciseCount: 0,
      completedSets: 0,
      totalVolumeKg: 0,
    });
  });
});
