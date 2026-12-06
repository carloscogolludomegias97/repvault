/** @jest-environment node */
import { createExercise, deleteExercise, ExerciseInUseError } from '../repositories/exerciseRepository';
import {
  deleteWorkoutSession,
  getGlobalStats,
  getLastPerformanceByExercise,
  getUnsyncedSessions,
  getWorkoutHistory,
  getWorkoutSessionById,
  getWorkoutSessionDetail,
  markSessionSynced,
  saveWorkoutSession,
  WorkoutValidationError,
} from '../repositories/workoutRepository';
import { exercises, routines, workoutSessions, workoutSets } from '../schema';
import { createTestDb, type TestDb } from '../testing/createTestDb';
import type { SaveWorkoutSessionInput, SaveWorkoutSetInput } from '@/types/workout';

const at = (iso: string) => new Date(iso);

describe('workoutRepository', () => {
  let testDb: TestDb;
  const db = () => testDb.db;

  let sentadilla: string;
  let press: string;
  let remo: string;

  beforeEach(() => {
    testDb = createTestDb();
    sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, db()).id;
    press = createExercise({ name: 'Press banca', muscleGroup: 'chest' }, db()).id;
    remo = createExercise({ name: 'Remo', muscleGroup: 'back' }, db()).id;
  });

  afterEach(() => {
    testDb.close();
  });

  const set = (
    exerciseId: string,
    exerciseOrder: number,
    setNumber: number,
    weightKg: number,
    reps: number,
    rpe: number | null = null,
  ): SaveWorkoutSetInput => ({ exerciseId, exerciseOrder, setNumber, weightKg, reps, rpe });

  const sessionInput = (
    overrides: Partial<SaveWorkoutSessionInput> = {},
  ): SaveWorkoutSessionInput => ({
    routineId: null,
    name: 'Pierna',
    startedAt: at('2026-12-01T10:00:00Z'),
    endedAt: at('2026-12-01T10:45:00Z'),
    notes: null,
    sets: [set(sentadilla, 0, 1, 100, 5), set(sentadilla, 0, 2, 100, 5)],
    ...overrides,
  });

  /** Inserta una sesión terminada sin pasar por el repositorio (para fechas controladas). */
  const insertRawSession = (id: string, startedAt: Date, endedAt: Date | null) => {
    db()
      .insert(workoutSessions)
      .values({ id, name: `Sesión ${id}`, startedAt, endedAt, durationSeconds: null })
      .run();
  };

  describe('saveWorkoutSession', () => {
    it('inserta la sesión y sus series en una transacción', () => {
      const saved = saveWorkoutSession(sessionInput({ notes: 'Buen día' }), db());

      expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(saved.name).toBe('Pierna');
      expect(saved.notes).toBe('Buen día');
      expect(saved.routineId).toBeNull();
      expect(saved.syncedToHealth).toBe(false);

      const rows = db().select().from(workoutSets).all();
      expect(rows).toHaveLength(2);
      expect(rows.every((r) => r.sessionId === saved.id && r.completed)).toBe(true);
    });

    it('conserva routineId si la rutina existe y lo anula si se borró durante la sesión', () => {
      const routine = db().insert(routines).values({ name: 'Pierna' }).returning().get();
      expect(saveWorkoutSession(sessionInput({ routineId: routine.id }), db()).routineId).toBe(
        routine.id,
      );
      const orphan = saveWorkoutSession(sessionInput({ routineId: 'rutina-borrada' }), db());
      expect(orphan.routineId).toBeNull();
      expect(db().select().from(workoutSets).all()).toHaveLength(4);
    });

    it('calcula durationSeconds a partir de startedAt y endedAt', () => {
      const saved = saveWorkoutSession(sessionInput(), db());
      expect(saved.durationSeconds).toBe(45 * 60);
    });

    it('nunca deja durationSeconds negativo', () => {
      const saved = saveWorkoutSession(
        sessionInput({ startedAt: at('2026-12-01T10:00:00Z'), endedAt: at('2026-12-01T09:00:00Z') }),
        db(),
      );
      expect(saved.durationSeconds).toBe(0);
    });

    it('guarda peso 0 (peso corporal) y RPE opcional', () => {
      saveWorkoutSession(sessionInput({ sets: [set(press, 0, 1, 0, 12, 8)] }), db());

      const [row] = db().select().from(workoutSets).all();
      expect(row?.weightKg).toBe(0);
      expect(row?.reps).toBe(12);
      expect(row?.rpe).toBe(8);
    });

    it('rechaza una sesión sin series con WorkoutValidationError y no inserta nada', () => {
      expect(() => saveWorkoutSession(sessionInput({ sets: [] }), db())).toThrow(WorkoutValidationError);
      expect(db().select().from(workoutSessions).all()).toHaveLength(0);
    });

    it('rechaza repeticiones inválidas (0, negativas o no finitas)', () => {
      for (const reps of [0, -1, Number.NaN]) {
        expect(() =>
          saveWorkoutSession(sessionInput({ sets: [set(sentadilla, 0, 1, 100, reps)] }), db()),
        ).toThrow(WorkoutValidationError);
      }
      expect(db().select().from(workoutSessions).all()).toHaveLength(0);
      expect(db().select().from(workoutSets).all()).toHaveLength(0);
    });

    it('rechaza un peso negativo', () => {
      expect(() =>
        saveWorkoutSession(sessionInput({ sets: [set(sentadilla, 0, 1, -5, 5)] }), db()),
      ).toThrow(WorkoutValidationError);
    });

    it('hace rollback completo si una serie viola una FK (ejercicio desconocido)', () => {
      const input = sessionInput({
        sets: [set(sentadilla, 0, 1, 100, 5), set('ejercicio-que-no-existe', 1, 1, 50, 8)],
      });

      expect(() => saveWorkoutSession(input, db())).toThrow();

      // Ni la sesión ni la primera serie válida deben quedar a medio guardar.
      expect(db().select().from(workoutSessions).all()).toHaveLength(0);
      expect(db().select().from(workoutSets).all()).toHaveLength(0);
    });

    it('es idempotente por id: un segundo guardado con el mismo id no inserta nada', () => {
      const first = saveWorkoutSession(sessionInput({ id: 'sesion-fija' }), db());
      const second = saveWorkoutSession(
        sessionInput({ id: 'sesion-fija', name: 'Otro nombre', sets: [set(press, 0, 1, 60, 8)] }),
        db(),
      );

      expect(second.id).toBe('sesion-fija');
      expect(second.name).toBe(first.name);
      expect(db().select().from(workoutSessions).all()).toHaveLength(1);
      expect(db().select().from(workoutSets).all()).toHaveLength(2);
    });
  });

  describe('getWorkoutHistory', () => {
    it('devuelve las sesiones más recientes primero', () => {
      saveWorkoutSession(
        sessionInput({ id: 'antigua', startedAt: at('2026-11-01T10:00:00Z'), endedAt: at('2026-11-01T11:00:00Z') }),
        db(),
      );
      saveWorkoutSession(
        sessionInput({ id: 'reciente', startedAt: at('2026-12-03T10:00:00Z'), endedAt: at('2026-12-03T11:00:00Z') }),
        db(),
      );
      saveWorkoutSession(
        sessionInput({ id: 'media', startedAt: at('2026-11-15T10:00:00Z'), endedAt: at('2026-11-15T11:00:00Z') }),
        db(),
      );

      expect(getWorkoutHistory({}, db()).map((h) => h.id)).toEqual(['reciente', 'media', 'antigua']);
    });

    it('aplica limit y offset', () => {
      for (let day = 1; day <= 5; day++) {
        const d = String(day).padStart(2, '0');
        saveWorkoutSession(
          sessionInput({
            id: `s-${d}`,
            startedAt: at(`2026-12-${d}T10:00:00Z`),
            endedAt: at(`2026-12-${d}T11:00:00Z`),
          }),
          db(),
        );
      }

      expect(getWorkoutHistory({ limit: 2 }, db()).map((h) => h.id)).toEqual(['s-05', 's-04']);
      expect(getWorkoutHistory({ limit: 2, offset: 2 }, db()).map((h) => h.id)).toEqual(['s-03', 's-02']);
      expect(getWorkoutHistory({ offset: 4 }, db()).map((h) => h.id)).toEqual(['s-01']);
      expect(getWorkoutHistory({ limit: 0 }, db())).toEqual([]);
    });

    it('calcula exerciseCount, setCount y totalVolumeKg', () => {
      saveWorkoutSession(
        sessionInput({
          id: 'completa',
          sets: [
            set(sentadilla, 0, 1, 100, 5), // 500
            set(sentadilla, 0, 2, 102.5, 4), // 410
            set(press, 1, 1, 60, 8), // 480
            set(press, 1, 2, 0, 12), // 0 (peso corporal)
          ],
        }),
        db(),
      );

      const [item] = getWorkoutHistory({}, db());
      expect(item).toMatchObject({
        id: 'completa',
        exerciseCount: 2,
        setCount: 4,
        durationSeconds: 45 * 60,
      });
      expect(item?.totalVolumeKg).toBeCloseTo(1390, 5);
    });

    it('excluye sesiones sin endedAt (en curso o abandonadas)', () => {
      insertRawSession('en-curso', at('2026-12-05T10:00:00Z'), null);
      saveWorkoutSession(sessionInput({ id: 'terminada' }), db());

      expect(getWorkoutHistory({}, db()).map((h) => h.id)).toEqual(['terminada']);
    });

    it('devuelve [] cuando no hay historial', () => {
      expect(getWorkoutHistory({}, db())).toEqual([]);
    });
  });

  describe('getWorkoutSessionDetail', () => {
    it('agrupa las series por ejercicio respetando exerciseOrder y ordena por setNumber', () => {
      // Se insertan desordenadas a propósito.
      const saved = saveWorkoutSession(
        sessionInput({
          sets: [
            set(press, 1, 2, 60, 6),
            set(sentadilla, 0, 2, 100, 5),
            set(press, 1, 1, 55, 8),
            set(sentadilla, 0, 1, 90, 8),
          ],
        }),
        db(),
      );

      const detail = getWorkoutSessionDetail(saved.id, db());
      expect(detail).toBeDefined();
      expect(detail?.exercises.map((e) => e.exercise.name)).toEqual(['Sentadilla', 'Press banca']);
      expect(detail?.exercises[0]?.exercise).toEqual({
        id: sentadilla,
        name: 'Sentadilla',
        muscleGroup: 'legs',
      });
      expect(detail?.exercises[0]?.sets.map((s) => s.setNumber)).toEqual([1, 2]);
      expect(detail?.exercises[0]?.sets.map((s) => s.weightKg)).toEqual([90, 100]);
      expect(detail?.exercises[1]?.sets.map((s) => s.setNumber)).toEqual([1, 2]);
      expect(detail?.exercises[1]?.sets.map((s) => s.weightKg)).toEqual([55, 60]);
    });

    it('calcula el volumen total de la sesión', () => {
      const saved = saveWorkoutSession(
        sessionInput({ sets: [set(sentadilla, 0, 1, 100, 5), set(press, 1, 1, 50, 10)] }),
        db(),
      );

      expect(getWorkoutSessionDetail(saved.id, db())?.totalVolumeKg).toBe(1000);
    });

    it('devuelve el session completo', () => {
      const saved = saveWorkoutSession(sessionInput({ notes: 'Notas' }), db());
      const detail = getWorkoutSessionDetail(saved.id, db());

      expect(detail?.session.id).toBe(saved.id);
      expect(detail?.session.notes).toBe('Notas');
    });

    it('devuelve undefined para una sesión inexistente', () => {
      expect(getWorkoutSessionDetail('no-existe', db())).toBeUndefined();
    });
  });

  describe('getLastPerformanceByExercise', () => {
    it('devuelve las series del ejercicio en la sesión terminada más reciente', () => {
      saveWorkoutSession(
        sessionInput({
          id: 'vieja',
          startedAt: at('2026-11-01T10:00:00Z'),
          endedAt: at('2026-11-01T11:00:00Z'),
          sets: [set(sentadilla, 0, 1, 80, 10)],
        }),
        db(),
      );
      saveWorkoutSession(
        sessionInput({
          id: 'nueva',
          startedAt: at('2026-12-02T10:00:00Z'),
          endedAt: at('2026-12-02T11:00:00Z'),
          sets: [set(sentadilla, 0, 1, 100, 5, 8), set(sentadilla, 0, 2, 105, 3)],
        }),
        db(),
      );

      const last = getLastPerformanceByExercise(sentadilla, db());
      expect(last).toEqual({
        exerciseId: sentadilla,
        sessionId: 'nueva',
        performedAt: at('2026-12-02T11:00:00Z').getTime(),
        sets: [
          { setNumber: 1, weightKg: 100, reps: 5, rpe: 8 },
          { setNumber: 2, weightKg: 105, reps: 3, rpe: null },
        ],
      });
    });

    it('ignora las series de otros ejercicios de la misma sesión', () => {
      saveWorkoutSession(
        sessionInput({
          id: 'mixta',
          sets: [set(sentadilla, 0, 1, 100, 5), set(press, 1, 1, 60, 8), set(press, 1, 2, 62, 6)],
        }),
        db(),
      );

      const last = getLastPerformanceByExercise(press, db());
      expect(last?.sessionId).toBe('mixta');
      expect(last?.sets.map((s) => s.weightKg)).toEqual([60, 62]);
      expect(last?.sets.every((s) => s.setNumber >= 1)).toBe(true);
    });

    it('devuelve null si el ejercicio nunca se ha registrado', () => {
      saveWorkoutSession(sessionInput({ sets: [set(sentadilla, 0, 1, 100, 5)] }), db());
      expect(getLastPerformanceByExercise(remo, db())).toBeNull();
    });

    it('devuelve null si solo hay sesiones sin terminar', () => {
      insertRawSession('en-curso', at('2026-12-05T10:00:00Z'), null);
      db()
        .insert(workoutSets)
        .values({ sessionId: 'en-curso', exerciseId: remo, setNumber: 1, weightKg: 40, reps: 10, completed: true })
        .run();

      expect(getLastPerformanceByExercise(remo, db())).toBeNull();
    });
  });

  describe('deleteWorkoutSession', () => {
    it('devuelve true y borra la sesión con sus series (CASCADE)', () => {
      const saved = saveWorkoutSession(sessionInput(), db());

      expect(deleteWorkoutSession(saved.id, db())).toBe(true);
      expect(db().select().from(workoutSessions).all()).toHaveLength(0);
      expect(db().select().from(workoutSets).all()).toHaveLength(0);
    });

    it('devuelve false si la sesión no existe', () => {
      expect(deleteWorkoutSession('no-existe', db())).toBe(false);
    });

    it('tras borrar, el ejercicio vuelve a ser borrable', () => {
      const saved = saveWorkoutSession(sessionInput({ sets: [set(remo, 0, 1, 40, 10)] }), db());

      expect(() => deleteExercise(remo, db())).toThrow(ExerciseInUseError);

      deleteWorkoutSession(saved.id, db());

      expect(deleteExercise(remo, db())).toBe(true);
    });
  });

  describe('Salud (Fase 4)', () => {
    /** Inserta una serie cruda para controlar `completed` y la sesión. */
    const insertRawSet = (
      sessionId: string,
      exerciseId: string,
      setNumber: number,
      weightKg: number,
      reps: number,
      completed: boolean,
    ) => {
      db()
        .insert(workoutSets)
        .values({ sessionId, exerciseId, exerciseOrder: 0, setNumber, weightKg, reps, completed })
        .run();
    };

    describe('getWorkoutSessionById', () => {
      it('devuelve la fila de la sesión sin series', () => {
        const saved = saveWorkoutSession(sessionInput({ notes: 'ok' }), db());
        const row = getWorkoutSessionById(saved.id, db());
        expect(row).toMatchObject({ id: saved.id, name: 'Pierna', notes: 'ok', syncedToHealth: false });
        expect(row).not.toHaveProperty('sets');
      });

      it('devuelve undefined si no existe', () => {
        expect(getWorkoutSessionById('no-existe', db())).toBeUndefined();
      });
    });

    describe('markSessionSynced', () => {
      it('marca synced_to_health y devuelve true', () => {
        const saved = saveWorkoutSession(sessionInput(), db());

        expect(markSessionSynced(saved.id, db())).toBe(true);

        expect(getWorkoutSessionById(saved.id, db())?.syncedToHealth).toBe(true);
      });

      it('devuelve true aunque ya estuviera marcada (idempotente)', () => {
        const saved = saveWorkoutSession(sessionInput(), db());
        markSessionSynced(saved.id, db());

        expect(markSessionSynced(saved.id, db())).toBe(true);
        expect(getWorkoutSessionById(saved.id, db())?.syncedToHealth).toBe(true);
      });

      it('devuelve false si la sesión no existe', () => {
        expect(markSessionSynced('no-existe', db())).toBe(false);
      });
    });

    describe('getUnsyncedSessions', () => {
      it('solo devuelve sesiones terminadas y no sincronizadas, la más antigua primero', () => {
        insertRawSession('tarde', at('2026-12-02T10:00:00Z'), at('2026-12-02T11:00:00Z'));
        insertRawSession('temprano', at('2026-12-01T10:00:00Z'), at('2026-12-01T11:00:00Z'));
        insertRawSession('en-curso', at('2026-12-03T10:00:00Z'), null);
        insertRawSession('ya-sync', at('2026-11-30T10:00:00Z'), at('2026-11-30T11:00:00Z'));
        markSessionSynced('ya-sync', db());

        const pending = getUnsyncedSessions(db()).map((s) => s.id);

        expect(pending).toEqual(['temprano', 'tarde']);
      });

      it('devuelve [] si no hay pendientes', () => {
        expect(getUnsyncedSessions(db())).toEqual([]);
      });
    });

    describe('getGlobalStats', () => {
      it('devuelve ceros en una BD vacía', () => {
        db().delete(exercises).run(); // la BD de prueba arranca con 3 ejercicios
        expect(getGlobalStats(db())).toEqual({ totalWorkouts: 0, totalVolumeKg: 0, totalExercises: 0 });
      });

      it('cuenta solo sesiones terminadas, volumen de series completadas y todos los ejercicios de la biblioteca', () => {
        // Terminada: 2 series completadas (100×5 + 80×8 = 1140).
        insertRawSession('s-ok', at('2026-12-01T10:00:00Z'), at('2026-12-01T11:00:00Z'));
        insertRawSet('s-ok', sentadilla, 1, 100, 5, true);
        insertRawSet('s-ok', sentadilla, 2, 80, 8, true);
        // Terminada pero con una serie sin completar: no suma volumen.
        insertRawSession('s-parcial', at('2026-12-02T10:00:00Z'), at('2026-12-02T11:00:00Z'));
        insertRawSet('s-parcial', press, 1, 60, 10, true);
        insertRawSet('s-parcial', press, 2, 999, 10, false);
        // En curso: ni sesión contada ni volumen.
        insertRawSession('s-curso', at('2026-12-03T10:00:00Z'), null);
        insertRawSet('s-curso', remo, 1, 40, 10, true);

        expect(getGlobalStats(db())).toEqual({
          totalWorkouts: 2,
          totalVolumeKg: 1140 + 600,
          totalExercises: 3,
        });
      });

      it('totalExercises cuenta la biblioteca aunque no haya entrenamientos', () => {
        expect(getGlobalStats(db())).toMatchObject({ totalWorkouts: 0, totalVolumeKg: 0, totalExercises: 3 });
      });
    });
  });
});
