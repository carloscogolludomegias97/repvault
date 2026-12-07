/** @jest-environment node */
import { createExercise } from '@/db/repositories/exerciseRepository';
import { createRoutine, getRoutineById } from '@/db/repositories/routineRepository';
import { saveWorkoutSession } from '@/db/repositories/workoutRepository';
import type { Exercise } from '@/db/schema';
import { workoutSessions, workoutSets } from '@/db/schema';
import { createTestDb, type TestDb } from '@/db/testing/createTestDb';
import { createMemoryStorage, type MemoryStorage } from '@/store/persistStorage';
import { createWorkoutStore } from '@/store/useWorkoutStore';
import type { RoutineDetail } from '@/types/routine';
import { WORKOUT_STORE_PERSIST_KEY } from '@/types/workout';

type Store = ReturnType<typeof createWorkoutStore>;

const T0 = Date.parse('2026-12-06T10:00:00Z');

describe('createWorkoutStore', () => {
  let testDb: TestDb;
  let storage: MemoryStorage;
  let now: number;
  let store: Store;
  let sentadilla: Exercise;
  let press: Exercise;

  const state = () => store.getState();
  const newStore = (s: MemoryStorage = storage) =>
    createWorkoutStore({ db: testDb.db, storage: s, now: () => now });

  beforeEach(() => {
    testDb = createTestDb();
    storage = createMemoryStorage();
    now = T0;
    store = newStore();
    sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, testDb.db);
    press = createExercise({ name: 'Press banca', muscleGroup: 'chest' }, testDb.db);
  });

  afterEach(() => {
    testDb.close();
  });

  const activeSets = (exerciseId: string) =>
    state().activeSession?.exercises.find((e) => e.exerciseId === exerciseId)?.sets ?? [];

  describe('sesión', () => {
    it('arranca sin sesión, con descanso por defecto de 90 s', () => {
      expect(state().activeSession).toBeNull();
      expect(state().restDurationSeconds).toBe(90);
      expect(state().isRestTimerRunning).toBe(false);
      expect(state().error).toBeNull();
    });

    it('startSession crea la sesión con nombre por defecto y es idempotente', () => {
      const id = state().startSession();
      expect(state().activeSession).toMatchObject({
        id,
        name: 'Entrenamiento libre',
        routineId: null,
        startedAt: T0,
        exercises: [],
      });

      now = T0 + 60_000;
      expect(state().startSession('Otro nombre', 'rutina-1')).toBe(id);
      expect(state().activeSession?.name).toBe('Entrenamiento libre');
      expect(state().activeSession?.startedAt).toBe(T0);
    });

    it('startSession usa el nombre y la rutina indicados (recortando espacios)', () => {
      store.getState().startSession('  Pierna  ', 'rutina-9');
      expect(state().activeSession).toMatchObject({ name: 'Pierna', routineId: 'rutina-9' });
    });

    it('addExerciseToSession añade el ejercicio con una serie vacía', () => {
      state().startSession();
      state().addExerciseToSession(sentadilla);

      const [exercise] = state().activeSession?.exercises ?? [];
      expect(exercise).toMatchObject({
        exerciseId: sentadilla.id,
        name: 'Sentadilla',
        muscleGroup: 'legs',
        coachNotes: null,
      });
      expect(exercise?.sets).toHaveLength(1);
      expect(exercise?.sets[0]).toMatchObject({
        weightKg: null,
        reps: null,
        rpe: null,
        completed: false,
      });
    });

    it('addExerciseToSession ignora un ejercicio duplicado', () => {
      state().startSession();
      state().addExerciseToSession(sentadilla);
      state().addExerciseToSession(sentadilla);

      expect(state().activeSession?.exercises).toHaveLength(1);
    });

    it('addExerciseToSession sin sesión activa no hace nada', () => {
      state().addExerciseToSession(sentadilla);
      expect(state().activeSession).toBeNull();
    });

    it('addExerciseToSession carga el rendimiento anterior desde la BD', () => {
      saveWorkoutSession(
        {
          routineId: null,
          name: 'Pierna anterior',
          startedAt: new Date(T0 - 7 * 86_400_000),
          endedAt: new Date(T0 - 7 * 86_400_000 + 3_600_000),
          notes: null,
          sets: [
            { exerciseId: sentadilla.id, exerciseOrder: 0, setNumber: 1, weightKg: 100, reps: 5, rpe: 8 },
            { exerciseId: sentadilla.id, exerciseOrder: 0, setNumber: 2, weightKg: 100, reps: 4, rpe: null },
          ],
        },
        testDb.db,
      );

      state().startSession();
      state().addExerciseToSession(sentadilla);
      state().addExerciseToSession(press);

      const previous = state().previousPerformance[sentadilla.id];
      expect(previous?.sets.map((s) => [s.weightKg, s.reps])).toEqual([
        [100, 5],
        [100, 4],
      ]);
      expect(state().previousPerformance[press.id]).toBeNull();
    });
  });

  describe('series', () => {
    beforeEach(() => {
      state().startSession();
      state().addExerciseToSession(sentadilla);
    });

    it('addSet copia peso y reps de la última serie del ejercicio', () => {
      state().updateSet(sentadilla.id, 0, { weightKg: 80, reps: 8 });
      state().addSet(sentadilla.id);

      const sets = activeSets(sentadilla.id);
      expect(sets).toHaveLength(2);
      expect(sets[1]).toMatchObject({ weightKg: 80, reps: 8, completed: false });
      expect(sets[1]?.id).not.toBe(sets[0]?.id);
    });

    it('addSet sin valores previos deja la serie vacía', () => {
      state().addSet(sentadilla.id);
      expect(activeSets(sentadilla.id)[1]).toMatchObject({ weightKg: null, reps: null });
    });

    it('updateSet actualiza solo la serie indicada', () => {
      state().addSet(sentadilla.id);
      state().updateSet(sentadilla.id, 1, { weightKg: 42.5, reps: 6, rpe: 9 });

      expect(activeSets(sentadilla.id)[0]).toMatchObject({ weightKg: null, reps: null });
      expect(activeSets(sentadilla.id)[1]).toMatchObject({ weightKg: 42.5, reps: 6, rpe: 9 });
    });

    it('toggleSetCompleted no completa una serie sin repeticiones', () => {
      state().updateSet(sentadilla.id, 0, { weightKg: 60 });

      expect(state().toggleSetCompleted(sentadilla.id, 0)).toBe(false);
      expect(activeSets(sentadilla.id)[0]?.completed).toBe(false);
      expect(state().isRestTimerRunning).toBe(false);
    });

    it('toggleSetCompleted completa la serie, normaliza peso null a 0 y arranca el descanso', () => {
      state().updateSet(sentadilla.id, 0, { reps: 10 });

      expect(state().toggleSetCompleted(sentadilla.id, 0)).toBe(true);
      expect(activeSets(sentadilla.id)[0]).toMatchObject({ completed: true, weightKg: 0, reps: 10 });
      expect(state().isRestTimerRunning).toBe(true);
      expect(state().restTimerSeconds).toBe(90);
      expect(state().restEndsAt).toBe(T0 + 90_000);
    });

    it('toggleSetCompleted usa la duración de descanso configurada', () => {
      state().setRestDuration(120);
      state().updateSet(sentadilla.id, 0, { reps: 5, weightKg: 100 });
      state().toggleSetCompleted(sentadilla.id, 0);

      expect(state().restTimerSeconds).toBe(120);
      expect(state().restEndsAt).toBe(T0 + 120_000);
    });

    it('desmarcar una serie devuelve false y no toca el descanso', () => {
      state().updateSet(sentadilla.id, 0, { reps: 5, weightKg: 100 });
      state().toggleSetCompleted(sentadilla.id, 0);
      state().stopRestTimer();

      expect(state().toggleSetCompleted(sentadilla.id, 0)).toBe(false);
      expect(activeSets(sentadilla.id)[0]?.completed).toBe(false);
      expect(state().isRestTimerRunning).toBe(false);
    });

    it('toggleSetCompleted devuelve false para índices o ejercicios inexistentes', () => {
      expect(state().toggleSetCompleted(sentadilla.id, 5)).toBe(false);
      expect(state().toggleSetCompleted('no-existe', 0)).toBe(false);
    });

    it('removeSet elimina la serie indicada', () => {
      state().addSet(sentadilla.id);
      state().updateSet(sentadilla.id, 1, { reps: 9 });
      state().removeSet(sentadilla.id, 0);

      expect(activeSets(sentadilla.id)).toHaveLength(1);
      expect(activeSets(sentadilla.id)[0]?.reps).toBe(9);
    });

    it('removeExerciseFromSession quita el ejercicio y sus series', () => {
      state().addExerciseToSession(press);
      state().removeExerciseFromSession(sentadilla.id);

      expect(state().activeSession?.exercises.map((e) => e.exerciseId)).toEqual([press.id]);
    });
  });

  describe('descanso', () => {
    beforeEach(() => {
      state().startSession();
      state().addExerciseToSession(sentadilla);
      state().updateSet(sentadilla.id, 0, { reps: 5, weightKg: 100 });
      state().toggleSetCompleted(sentadilla.id, 0);
    });

    it('addRestTime suma y resta 15 s desde el fin actual', () => {
      state().addRestTime(15);
      expect(state().restEndsAt).toBe(T0 + 105_000);
      expect(state().restTimerSeconds).toBe(105);

      state().addRestTime(-15);
      state().addRestTime(-15);
      expect(state().restEndsAt).toBe(T0 + 75_000);
      expect(state().restTimerSeconds).toBe(75);
      expect(state().isRestTimerRunning).toBe(true);
    });

    it('addRestTime detiene el descanso si el resultado es <= 0', () => {
      state().startRestTimer(10);
      state().addRestTime(-15);

      expect(state().isRestTimerRunning).toBe(false);
      expect(state().restEndsAt).toBeNull();
      expect(state().restTimerSeconds).toBe(0);
    });

    it('addRestTime detiene el descanso si ya ha vencido', () => {
      now = T0 + 200_000;
      state().addRestTime(15);

      expect(state().isRestTimerRunning).toBe(false);
      expect(state().restEndsAt).toBeNull();
    });

    it('addRestTime sin descanso en curso no hace nada', () => {
      state().stopRestTimer();
      state().addRestTime(15);
      expect(state().restEndsAt).toBeNull();
      expect(state().isRestTimerRunning).toBe(false);
    });

    it('stopRestTimer limpia el descanso', () => {
      state().stopRestTimer();
      expect(state().isRestTimerRunning).toBe(false);
      expect(state().restEndsAt).toBeNull();
      expect(state().restTimerSeconds).toBe(0);
    });

    it('startRestTimer reinicia el descanso desde el instante actual', () => {
      now = T0 + 30_000;
      state().startRestTimer(60);
      expect(state().restEndsAt).toBe(T0 + 90_000);
      expect(state().restTimerSeconds).toBe(60);
    });

    it('setRestDuration cambia la duración por defecto sin tocar el descanso en curso', () => {
      const endsAt = state().restEndsAt;
      state().setRestDuration(45.4);

      expect(state().restDurationSeconds).toBe(45);
      expect(state().restEndsAt).toBe(endsAt);
    });

    it('setRestDuration nunca baja de 1 s', () => {
      state().setRestDuration(0);
      expect(state().restDurationSeconds).toBe(1);
    });
  });

  describe('finishSession', () => {
    it('guarda solo las series completadas, limpia sesión y descanso y devuelve el id', () => {
      const id = state().startSession('Pierna');
      state().addExerciseToSession(sentadilla);
      state().updateSet(sentadilla.id, 0, { weightKg: 100, reps: 5 });
      state().toggleSetCompleted(sentadilla.id, 0);
      state().addSet(sentadilla.id); // sin completar: no debe guardarse
      state().addExerciseToSession(press); // sin series completadas: no debe guardarse

      now = T0 + 45 * 60_000;
      const savedId = state().finishSession('  Buen día  ');

      expect(savedId).toBe(id);
      expect(state().activeSession).toBeNull();
      expect(state().previousPerformance).toEqual({});
      expect(state().isRestTimerRunning).toBe(false);
      expect(state().restEndsAt).toBeNull();
      expect(state().error).toBeNull();
      expect(state().isSaving).toBe(false);

      const session = testDb.db.select().from(workoutSessions).all();
      expect(session).toHaveLength(1);
      expect(session[0]).toMatchObject({ id, name: 'Pierna', notes: 'Buen día', durationSeconds: 2700 });

      const sets = testDb.db.select().from(workoutSets).all();
      expect(sets).toHaveLength(1);
      expect(sets[0]).toMatchObject({ exerciseId: sentadilla.id, weightKg: 100, reps: 5, setNumber: 1 });
    });

    it('guarda la sesión con syncedToHealth=false sin depender de ningún servicio de salud', () => {
      state().startSession('Pierna');
      state().addExerciseToSession(sentadilla);
      state().updateSet(sentadilla.id, 0, { weightKg: 100, reps: 5 });
      state().toggleSetCompleted(sentadilla.id, 0);

      const savedId = state().finishSession();

      const row = testDb.db.select().from(workoutSessions).all()[0];
      expect(row).toMatchObject({ id: savedId, syncedToHealth: false });
      expect(state().error).toBeNull();
    });

    it('sin series completadas devuelve undefined, muestra error y conserva la sesión', () => {
      const id = state().startSession();
      state().addExerciseToSession(sentadilla);

      expect(state().finishSession()).toBeUndefined();
      expect(state().error).toBe('Completa al menos una serie antes de terminar el entrenamiento.');
      expect(state().activeSession?.id).toBe(id);
      expect(testDb.db.select().from(workoutSessions).all()).toHaveLength(0);
    });

    it('sin sesión activa devuelve undefined con error', () => {
      expect(state().finishSession()).toBeUndefined();
      expect(state().error).toBe('No hay ningún entrenamiento en curso.');
    });

    it('si falla la BD devuelve undefined, guarda el error y conserva la sesión', () => {
      const id = state().startSession();
      state().addExerciseToSession({ ...sentadilla, id: 'ejercicio-fantasma' });
      state().updateSet('ejercicio-fantasma', 0, { weightKg: 50, reps: 8 });
      state().toggleSetCompleted('ejercicio-fantasma', 0);

      expect(state().finishSession()).toBeUndefined();
      expect(state().error).toEqual(expect.any(String));
      expect(state().isSaving).toBe(false);
      expect(state().activeSession?.id).toBe(id);
      expect(state().isRestTimerRunning).toBe(true);
      expect(testDb.db.select().from(workoutSessions).all()).toHaveLength(0);

      state().clearError();
      expect(state().error).toBeNull();
    });
    it('guarda el routineId de la sesión iniciada desde una rutina', () => {
      // La rutina debe existir en BD: el repositorio no conserva un routineId huérfano.
      const routine = createRoutine(
        { name: 'Pierna', exercises: [{ exerciseId: sentadilla.id, targetSets: 3, targetReps: '8', restSeconds: 90 }] },
        testDb.db,
      );
      state().startSessionFromRoutine(getRoutineById(routine.id, testDb.db)!);
      state().updateSet(sentadilla.id, 0, { reps: 8, weightKg: 80 });
      state().toggleSetCompleted(sentadilla.id, 0);

      const savedId = state().finishSession();

      const row = testDb.db.select().from(workoutSessions).all()[0];
      expect(row).toMatchObject({ id: savedId, name: 'Pierna', routineId: routine.id });
    });
  });

  describe('discardSession', () => {
    it('descarta la sesión sin guardar nada y detiene el descanso', () => {
      state().startSession();
      state().addExerciseToSession(sentadilla);
      state().updateSet(sentadilla.id, 0, { reps: 5, weightKg: 100 });
      state().toggleSetCompleted(sentadilla.id, 0);

      state().discardSession();

      expect(state().activeSession).toBeNull();
      expect(state().previousPerformance).toEqual({});
      expect(state().isRestTimerRunning).toBe(false);
      expect(state().restEndsAt).toBeNull();
      expect(testDb.db.select().from(workoutSessions).all()).toHaveLength(0);
      expect(testDb.db.select().from(workoutSets).all()).toHaveLength(0);
    });
  });

  describe('startSessionFromRoutine', () => {
    const routineOf = (): RoutineDetail => ({
      id: 'r1',
      name: 'Pierna y pecho',
      description: null,
      isFromCoach: true,
      createdAt: new Date(T0),
      updatedAt: new Date(T0),
      // Desordenado a propósito: se respeta orderIndex.
      exercises: [
        { id: 're2', orderIndex: 1, targetSets: 2, targetReps: '12', restSeconds: 0, notes: null, exercise: press },
        { id: 're1', orderIndex: 0, targetSets: 3, targetReps: '8-10', restSeconds: 120, notes: 'Lento', exercise: sentadilla },
      ],
    });

    it('crea la sesión con nombre, routineId, ejercicios en orden, objetivos y series vacías', () => {
      saveWorkoutSession(
        {
          routineId: null,
          name: 'Previa',
          startedAt: new Date(T0 - 86_400_000),
          endedAt: new Date(T0 - 86_000_000),
          notes: null,
          sets: [{ exerciseId: sentadilla.id, exerciseOrder: 0, setNumber: 1, weightKg: 80, reps: 8, rpe: null }],
        },
        testDb.db,
      );

      const id = state().startSessionFromRoutine(routineOf());
      const session = state().activeSession;
      expect(session).toMatchObject({ id, name: 'Pierna y pecho', routineId: 'r1', startedAt: T0 });
      expect(session?.exercises.map((e) => e.exerciseId)).toEqual([sentadilla.id, press.id]);
      expect(session?.exercises[0]?.target).toEqual({ sets: 3, reps: '8-10', restSeconds: 120, notes: 'Lento' });
      expect(activeSets(sentadilla.id)).toHaveLength(3);
      expect(activeSets(press.id)).toHaveLength(2);
      expect(activeSets(sentadilla.id).every((s) => s.weightKg === null && s.reps === null && !s.completed)).toBe(true);
      expect(state().previousPerformance[sentadilla.id]?.sets).toEqual([
        { setNumber: 1, weightKg: 80, reps: 8, rpe: null },
      ]);
      expect(state().previousPerformance[press.id]).toBeNull();
    });

    it('no hace nada si ya hay una sesión activa', () => {
      const existing = state().startSession();
      expect(state().startSessionFromRoutine(routineOf())).toBe(existing);
      expect(state().activeSession?.routineId).toBeNull();
      expect(state().activeSession?.exercises).toHaveLength(0);
    });

    it('usa el descanso del objetivo (0 = sin descanso) y el global sin objetivo', () => {
      state().startSessionFromRoutine(routineOf());
      state().updateSet(sentadilla.id, 0, { reps: 8 });
      state().toggleSetCompleted(sentadilla.id, 0);
      expect(state().restTimerSeconds).toBe(120);

      state().stopRestTimer();
      state().updateSet(press.id, 0, { reps: 12 });
      expect(state().toggleSetCompleted(press.id, 0)).toBe(true);
      expect(state().isRestTimerRunning).toBe(false);

      const libre = createExercise({ name: 'Plancha', muscleGroup: 'core' }, testDb.db);
      state().addExerciseToSession(libre);
      state().updateSet(libre.id, 0, { reps: 1 });
      state().toggleSetCompleted(libre.id, 0);
      expect(state().restTimerSeconds).toBe(90);
    });

    it('al completar una serie el descanso dura el del objetivo (120 s -> restEndsAt = ahora + 120 s)', () => {
      state().startSessionFromRoutine(routineOf());
      state().updateSet(sentadilla.id, 0, { reps: 8 });

      now = T0 + 5_000;
      expect(state().toggleSetCompleted(sentadilla.id, 0)).toBe(true);

      expect(state()).toMatchObject({
        isRestTimerRunning: true,
        restTimerSeconds: 120,
        restEndsAt: T0 + 5_000 + 120_000,
      });
    });

    it('un objetivo con descanso 0 no arranca temporizador al completar', () => {
      state().startSessionFromRoutine(routineOf());
      state().updateSet(press.id, 0, { reps: 12 });

      expect(state().toggleSetCompleted(press.id, 0)).toBe(true);
      expect(state()).toMatchObject({ isRestTimerRunning: false, restEndsAt: null });
    });

    it('un ejercicio repetido en la rutina se carga una sola vez (se conserva el primero)', () => {
      const routine = routineOf();
      routine.exercises.push({
        id: 're3',
        orderIndex: 2,
        targetSets: 5,
        targetReps: '20',
        restSeconds: 30,
        notes: null,
        exercise: sentadilla,
      });

      state().startSessionFromRoutine(routine);

      const exercises = state().activeSession?.exercises ?? [];
      expect(exercises.map((e) => e.exerciseId)).toEqual([sentadilla.id, press.id]);
      expect(exercises[0]?.target?.sets).toBe(3);
    });

    it('usa "Entrenamiento libre" si la rutina tiene un nombre vacío', () => {
      state().startSessionFromRoutine({ ...routineOf(), name: '   ' });
      expect(state().activeSession?.name).toBe('Entrenamiento libre');
    });

    it('los objetivos sobreviven a un reinicio (persistencia)', () => {
      state().startSessionFromRoutine(routineOf());
      const restarted = newStore();
      expect(restarted.getState().activeSession?.exercises[1]?.target?.reps).toBe('12');
    });
  });

  describe('persistencia entre reinicios', () => {
    it('restaura la sesión activa y el temporizador de descanso al crear un store nuevo', () => {
      const id = state().startSession('Pierna');
      state().addExerciseToSession(sentadilla);
      state().updateSet(sentadilla.id, 0, { weightKg: 90, reps: 6 });
      state().toggleSetCompleted(sentadilla.id, 0);
      state().setRestDuration(120);

      expect(storage.data.has(WORKOUT_STORE_PERSIST_KEY)).toBe(true);

      // Simula cerrar y reabrir la app: mismo almacenamiento, store nuevo.
      now = T0 + 20_000;
      const restarted = newStore();
      const restored = restarted.getState();

      expect(restored.activeSession?.id).toBe(id);
      expect(restored.activeSession?.name).toBe('Pierna');
      expect(restored.activeSession?.startedAt).toBe(T0);
      expect(restored.activeSession?.exercises[0]?.sets[0]).toMatchObject({
        weightKg: 90,
        reps: 6,
        completed: true,
      });
      expect(restored.isRestTimerRunning).toBe(true);
      expect(restored.restEndsAt).toBe(T0 + 90_000);
      expect(restored.restTimerSeconds).toBe(90);
      expect(restored.restDurationSeconds).toBe(120);
    });

    it('tras terminar la sesión, un store nuevo arranca sin sesión', () => {
      state().startSession();
      state().addExerciseToSession(sentadilla);
      state().updateSet(sentadilla.id, 0, { reps: 5, weightKg: 100 });
      state().toggleSetCompleted(sentadilla.id, 0);
      state().finishSession();

      expect(newStore().getState().activeSession).toBeNull();
    });
  });
});
