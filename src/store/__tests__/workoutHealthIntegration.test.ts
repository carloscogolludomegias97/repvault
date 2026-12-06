/**
 * Integración Workout ↔ Salud (Fase 4): `finishSession` notifica el guardado y la app nunca
 * pierde el entrenamiento aunque Salud falle o no exista.
 */
import { createExercise } from '@/db/repositories/exerciseRepository';
import type { Exercise } from '@/db/schema';
import { getWorkoutSessionById } from '@/db/repositories/workoutRepository';
import { workoutSessions } from '@/db/schema';
import { createTestDb, type TestDb } from '@/db/testing/createTestDb';
import { unsupportedHealthService } from '@/services/health/unsupported';
import { createHealthStore, startHealthAutoSync } from '@/store/useHealthStore';
import { createMemoryStorage } from '@/store/persistStorage';
import { clearWorkoutSavedListenersForTesting } from '@/store/workoutEvents';
import { createWorkoutStore } from '@/store/useWorkoutStore';

const T0 = Date.parse('2026-12-06T10:00:00Z');

describe('finishSession y Salud', () => {
  let testDb: TestDb;
  let now: number;
  let sentadilla: Exercise;

  beforeEach(() => {
    testDb = createTestDb();
    now = T0;
    sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, testDb.db);
  });

  afterEach(() => {
    clearWorkoutSavedListenersForTesting();
    testDb.close();
    jest.restoreAllMocks();
  });

  /** Store con una serie completada lista para terminar. */
  const readyStore = (onSessionSaved?: (id: string) => void) => {
    const store = createWorkoutStore({
      db: testDb.db,
      storage: createMemoryStorage(),
      now: () => now,
      onSessionSaved,
    });
    store.getState().startSession('Pierna');
    store.getState().addExerciseToSession(sentadilla);
    store.getState().updateSet(sentadilla.id, 0, { weightKg: 100, reps: 5 });
    store.getState().toggleSetCompleted(sentadilla.id, 0);
    now = T0 + 60 * 60_000;
    return store;
  };

  it('llama a onSessionSaved con el id una vez guardada la sesión en BD', () => {
    const seenInDb: boolean[] = [];
    const onSessionSaved = jest.fn((id: string) => {
      seenInDb.push(getWorkoutSessionById(id, testDb.db) !== undefined);
    });
    const store = readyStore(onSessionSaved);

    const id = store.getState().finishSession();

    expect(id).toEqual(expect.any(String));
    expect(onSessionSaved).toHaveBeenCalledTimes(1);
    expect(onSessionSaved).toHaveBeenCalledWith(id);
    expect(seenInDb).toEqual([true]);
  });

  it('un onSessionSaved que lanza no rompe finishSession: devuelve id, guarda y limpia la sesión', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const store = readyStore(() => {
      throw new Error('listener roto');
    });

    const id = store.getState().finishSession();

    expect(id).toEqual(expect.any(String));
    expect(testDb.db.select().from(workoutSessions).all()).toHaveLength(1);
    expect(store.getState().activeSession).toBeNull();
    expect(store.getState().error).toBeNull();
    expect(store.getState().isSaving).toBe(false);
    expect(warn).toHaveBeenCalled();
  });

  it('si el guardado falla no se notifica', () => {
    const onSessionSaved = jest.fn();
    const store = readyStore(onSessionSaved);
    // Ejercicio borrado durante la sesión: falla la FK al guardar.
    store.getState().addExerciseToSession({ id: 'ejercicio-fantasma' } as never);
    store.getState().updateSet('ejercicio-fantasma', 0, { weightKg: 50, reps: 8 });
    store.getState().toggleSetCompleted('ejercicio-fantasma', 0);

    expect(store.getState().finishSession()).toBeUndefined();

    expect(onSessionSaved).not.toHaveBeenCalled();
    expect(store.getState().error).toEqual(expect.any(String));
  });

  it('con Salud no disponible guarda igualmente en local con syncedToHealth=false (resiliencia)', async () => {
    const healthStore = createHealthStore({
      db: testDb.db,
      service: unsupportedHealthService,
      storage: createMemoryStorage(),
      now: () => now,
    });
    const stop = startHealthAutoSync(healthStore);
    try {
      const store = readyStore(); // emisión por defecto (emitWorkoutSaved) → la escucha el store de salud

      const id = store.getState().finishSession();
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(id).toEqual(expect.any(String));
      expect(getWorkoutSessionById(id!, testDb.db)).toMatchObject({ syncedToHealth: false });
      expect(store.getState().error).toBeNull();
      expect(healthStore.getState()).toMatchObject({
        platform: 'unsupported',
        permissionStatus: 'unavailable',
        unsyncedCount: 1,
      });
    } finally {
      stop();
    }
  });
});
