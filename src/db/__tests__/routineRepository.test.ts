/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { createExercise } from '../repositories/exerciseRepository';
import { saveWorkoutSession } from '../repositories/workoutRepository';
import {
  countRoutinesUsingExercise,
  createRoutine,
  deleteRoutine,
  duplicateRoutine,
  getAllRoutines,
  getRoutineById,
  updateRoutine,
} from '../repositories/routineRepository';
import { exercises, workoutSessions } from '../schema';
import { createTestDb, type TestDb } from '../testing/createTestDb';
import { RoutineValidationError, type RoutineInput } from '@/types/routine';

const T0 = Date.parse('2026-12-01T10:00:00Z');
const T1 = Date.parse('2026-12-02T18:30:00Z');

describe('routineRepository', () => {
  let testDb: TestDb;
  const db = () => testDb.db;

  let sentadilla: string;
  let press: string;
  let remo: string;
  let curl: string;
  let plancha: string;

  const count = (table: 'routines' | 'routine_exercises') =>
    (testDb.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

  const ex = (exerciseId: string, overrides: Partial<RoutineInput['exercises'][number]> = {}) => ({
    exerciseId,
    targetSets: 3,
    targetReps: '10',
    restSeconds: 90,
    ...overrides,
  });

  const input = (overrides: Partial<RoutineInput> = {}): RoutineInput => ({
    name: 'Tren superior',
    exercises: [ex(press), ex(remo)],
    ...overrides,
  });

  /** Espera un RoutineValidationError con el campo (y fila) indicados. */
  const expectValidation = (fn: () => unknown, field: string, exerciseIndex: number | null = null) => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(RoutineValidationError);
      expect((e as RoutineValidationError).field).toBe(field);
      expect((e as RoutineValidationError).exerciseIndex).toBe(exerciseIndex);
      return;
    }
    throw new Error('Se esperaba un RoutineValidationError');
  };

  beforeEach(() => {
    testDb = createTestDb();
    sentadilla = createExercise({ name: 'Sentadilla trasera', muscleGroup: 'legs' }, db()).id;
    press = createExercise({ name: 'Press banca', muscleGroup: 'chest' }, db()).id;
    remo = createExercise({ name: 'Remo con mancuerna', muscleGroup: 'back' }, db()).id;
    curl = createExercise({ name: 'Curl de bíceps', muscleGroup: 'arms' }, db()).id;
    plancha = createExercise({ name: 'Plancha frontal', muscleGroup: 'core' }, db()).id;
  });

  afterEach(() => {
    jest.useRealTimers();
    testDb.close();
  });

  describe('createRoutine', () => {
    it('conserva el orden de los ejercicios (orderIndex = posición)', () => {
      const created = createRoutine(input({ exercises: [ex(curl), ex(press), ex(sentadilla)] }), db());

      expect(created.exercises.map((e) => e.exercise.id)).toEqual([curl, press, sentadilla]);
      expect(created.exercises.map((e) => e.orderIndex)).toEqual([0, 1, 2]);
      expect(getRoutineById(created.id, db())?.exercises.map((e) => e.exercise.id)).toEqual([
        curl,
        press,
        sentadilla,
      ]);
    });

    it('normaliza targetReps ("8 - 10" -> "8-10", "08" -> "8", "10-10" -> "10")', () => {
      const created = createRoutine(
        input({ exercises: [ex(press, { targetReps: '8 - 10' }), ex(remo, { targetReps: '08' }), ex(curl, { targetReps: '10-10' })] }),
        db(),
      );

      expect(created.exercises.map((e) => e.targetReps)).toEqual(['8-10', '8', '10']);
    });

    it('aplica valores por defecto: descripción null, isFromCoach false, notas null', () => {
      const created = createRoutine(input({ name: '  Mi rutina  ' }), db());

      expect(created.name).toBe('Mi rutina');
      expect(created.description).toBeNull();
      expect(created.isFromCoach).toBe(false);
      expect(created.exercises[0]?.notes).toBeNull();
    });

    it('guarda isFromCoach y descripción cuando se indican', () => {
      const created = createRoutine(
        input({ description: '  Lunes  ', isFromCoach: true, exercises: [ex(press, { notes: '  Lento  ' })] }),
        db(),
      );

      expect(created).toMatchObject({ description: 'Lunes', isFromCoach: true });
      expect(created.exercises[0]?.notes).toBe('Lento');
    });

    it('rechaza un nombre vacío (campo name)', () => {
      expectValidation(() => createRoutine(input({ name: '   ' }), db()), 'name');
    });

    it('rechaza una rutina sin ejercicios (campo exercises)', () => {
      expectValidation(() => createRoutine(input({ exercises: [] }), db()), 'exercises');
    });

    it('rechaza un ejercicio repetido (campo exerciseId, fila del duplicado)', () => {
      expectValidation(() => createRoutine(input({ exercises: [ex(press), ex(remo), ex(press)] }), db()), 'exerciseId', 2);
    });

    it('rechaza repeticiones inválidas (campo targetReps)', () => {
      expectValidation(() => createRoutine(input({ exercises: [ex(press, { targetReps: 'abc' })] }), db()), 'targetReps', 0);
      expectValidation(() => createRoutine(input({ exercises: [ex(press, { targetReps: '10-8' })] }), db()), 'targetReps', 0);
      expectValidation(() => createRoutine(input({ exercises: [ex(press, { targetReps: '0' })] }), db()), 'targetReps', 0);
    });

    it('rechaza series fuera de 1..20 (campo targetSets)', () => {
      expectValidation(() => createRoutine(input({ exercises: [ex(press, { targetSets: 0 })] }), db()), 'targetSets', 0);
      expectValidation(() => createRoutine(input({ exercises: [ex(press), ex(remo, { targetSets: 21 })] }), db()), 'targetSets', 1);
      expectValidation(() => createRoutine(input({ exercises: [ex(press, { targetSets: 2.5 })] }), db()), 'targetSets', 0);
    });

    it('rechaza descansos fuera de 0..600 (campo restSeconds)', () => {
      expectValidation(() => createRoutine(input({ exercises: [ex(press, { restSeconds: -1 })] }), db()), 'restSeconds', 0);
      expectValidation(() => createRoutine(input({ exercises: [ex(press, { restSeconds: 601 })] }), db()), 'restSeconds', 0);
    });

    it('acepta descanso 0 y el límite 600', () => {
      const created = createRoutine(input({ exercises: [ex(press, { restSeconds: 0 }), ex(remo, { restSeconds: 600 })] }), db());
      expect(created.exercises.map((e) => e.restSeconds)).toEqual([0, 600]);
    });

    it('rechaza un ejercicio inexistente (campo exerciseId) y no persiste nada', () => {
      expectValidation(
        () => createRoutine(input({ exercises: [ex(press), ex('no-existe')] }), db()),
        'exerciseId',
        1,
      );
      expect(count('routines')).toBe(0);
      expect(count('routine_exercises')).toBe(0);
    });

    it('no persiste nada si la validación falla a mitad de la lista', () => {
      expect(() => createRoutine(input({ exercises: [ex(press), ex(remo, { targetSets: 0 })] }), db())).toThrow(
        RoutineValidationError,
      );
      expect(count('routines')).toBe(0);
      expect(count('routine_exercises')).toBe(0);
    });
  });

  describe('getRoutineById', () => {
    it('devuelve undefined si no existe', () => {
      expect(getRoutineById('no-existe', db())).toBeUndefined();
    });

    it('devuelve los ejercicios ordenados por orderIndex con los datos completos del ejercicio', () => {
      const created = createRoutine(
        input({ exercises: [ex(remo, { targetSets: 4, targetReps: '8 - 12', restSeconds: 60, notes: 'Pausa' }), ex(press)] }),
        db(),
      );
      // Inserta un desorden deliberado en orderIndex para comprobar que se ordena al leer.
      testDb.sqlite.prepare('UPDATE routine_exercises SET order_index = 5 WHERE exercise_id = ?').run(remo);
      testDb.sqlite.prepare('UPDATE routine_exercises SET order_index = -1 WHERE exercise_id = ?').run(press);

      const detail = getRoutineById(created.id, db());
      expect(detail?.exercises.map((e) => e.exercise.id)).toEqual([press, remo]);

      const remoRow = detail?.exercises[1];
      expect(remoRow).toMatchObject({
        orderIndex: 5,
        targetSets: 4,
        targetReps: '8-12',
        restSeconds: 60,
        notes: 'Pausa',
      });
      expect(remoRow?.exercise).toEqual(
        db().select().from(exercises).where(eq(exercises.id, remo)).get(),
      );
    });
  });

  describe('getAllRoutines', () => {
    const groupsRoutine = (name: string, ids: string[], extra: Partial<RoutineInput> = {}) =>
      createRoutine(input({ name, exercises: ids.map((id) => ex(id)), ...extra }), db());

    it('devuelve exerciseCount y la lista vacía si no hay rutinas', () => {
      expect(getAllRoutines({}, db())).toEqual([]);

      groupsRoutine('Con tres', [press, remo, curl]);
      const [summary] = getAllRoutines({}, db());
      expect(summary?.exerciseCount).toBe(3);
    });

    it('muscleGroups: máximo 3, por frecuencia y, a igualdad, por primera aparición', () => {
      // Orden de ejercicios: back, legs, back, chest, legs, core
      //   back 2 (primera 0), legs 2 (primera 1), chest 1, core 1  -> back, legs, chest (core fuera)
      const back = createExercise({ name: 'Jalón', muscleGroup: 'back' }, db()).id;
      const legs = createExercise({ name: 'Prensa', muscleGroup: 'legs' }, db()).id;
      const chest = createExercise({ name: 'Aperturas', muscleGroup: 'chest' }, db()).id;
      const core = createExercise({ name: 'Crunch', muscleGroup: 'core' }, db()).id;
      createRoutine(input({ name: 'Orden', exercises: [ex(remo), ex(sentadilla), ex(back), ex(chest), ex(legs), ex(core)] }), db());

      const summaries = getAllRoutines({}, db());
      const orden = summaries.find((s) => s.name === 'Orden');
      expect(orden?.muscleGroups).toEqual(['back', 'legs', 'chest']);
      expect(orden?.exerciseCount).toBe(6);
    });

    it('muscleGroups sin repetir grupos y en orden de aparición cuando hay empate', () => {
      groupsRoutine('Empuje', [press, curl]);
      const [summary] = getAllRoutines({ search: 'Empuje' }, db());
      expect(summary?.muscleGroups).toEqual(['chest', 'arms']);
    });

    it('ordena por nombre sin distinguir mayúsculas y luego por id', () => {
      groupsRoutine('beta', [press]);
      groupsRoutine('Alfa', [press]);
      groupsRoutine('gamma', [press]);

      expect(getAllRoutines({}, db()).map((r) => r.name)).toEqual(['Alfa', 'beta', 'gamma']);
    });

    it('busca por nombre sin distinguir mayúsculas', () => {
      groupsRoutine('Tren Superior', [press]);
      groupsRoutine('Tren Inferior', [sentadilla]);

      expect(getAllRoutines({ search: '  SUPERIOR ' }, db()).map((r) => r.name)).toEqual(['Tren Superior']);
    });

    it('distingue sin mayúsculas también con acentos (SQLite lower() solo pliega ASCII)', () => {
      groupsRoutine('Élite de fuerza', [press]);
      groupsRoutine('Ángel', [press]);

      expect(getAllRoutines({ search: 'élite' }, db()).map((r) => r.name)).toEqual(['Élite de fuerza']);
      expect(getAllRoutines({ search: 'ÁNGEL' }, db()).map((r) => r.name)).toEqual(['Ángel']);
    });

    it('trata % y _ como texto literal en la búsqueda (no como comodines)', () => {
      groupsRoutine('100% fuerza', [press]);
      groupsRoutine('Cualquier cosa', [press]);
      groupsRoutine('Fuerza_A', [press]);

      expect(getAllRoutines({ search: '%' }, db()).map((r) => r.name)).toEqual(['100% fuerza']);
      expect(getAllRoutines({ search: '_' }, db()).map((r) => r.name)).toEqual(['Fuerza_A']);
    });

    it('filtra solo entrenadora u origen propio', () => {
      groupsRoutine('Mía', [press]);
      createRoutine(input({ name: 'De la entrenadora', isFromCoach: true, exercises: [ex(remo)] }), db());

      expect(getAllRoutines({ onlyCoach: true }, db()).map((r) => r.name)).toEqual(['De la entrenadora']);
      expect(getAllRoutines({ onlyMine: true }, db()).map((r) => r.name)).toEqual(['Mía']);
    });

    it('con onlyCoach y onlyMine a la vez no filtra por origen', () => {
      groupsRoutine('Mía', [press]);
      createRoutine(input({ name: 'De la entrenadora', isFromCoach: true, exercises: [ex(remo)] }), db());

      expect(getAllRoutines({ onlyCoach: true, onlyMine: true }, db())).toHaveLength(2);
    });

    it('combina búsqueda y origen', () => {
      groupsRoutine('Tren mío', [press]);
      createRoutine(input({ name: 'Tren de ella', isFromCoach: true, exercises: [ex(remo)] }), db());

      expect(getAllRoutines({ search: 'tren', onlyCoach: true }, db()).map((r) => r.name)).toEqual(['Tren de ella']);
    });
  });

  describe('updateRoutine', () => {
    it('reemplaza ejercicios y orden, actualiza updatedAt y conserva createdAt', () => {
      jest.useFakeTimers({ now: T0 });
      const created = createRoutine(input({ exercises: [ex(press), ex(remo)] }), db());

      jest.setSystemTime(T1);
      const updated = updateRoutine(
        created.id,
        input({ name: 'Renombrada', exercises: [ex(curl, { restSeconds: 60 }), ex(press, { targetReps: '5' })] }),
        db(),
      );

      expect(updated?.name).toBe('Renombrada');
      expect(updated?.exercises.map((e) => e.exercise.id)).toEqual([curl, press]);
      expect(updated?.exercises[0]).toMatchObject({ orderIndex: 0, restSeconds: 60 });
      expect(updated?.exercises[1]).toMatchObject({ orderIndex: 1, targetReps: '5' });
      expect(updated?.updatedAt).toEqual(new Date(T1));
      expect(updated?.createdAt).toEqual(created.createdAt);
      expect(count('routine_exercises')).toBe(2);
    });

    it('devuelve undefined si la rutina no existe', () => {
      expect(updateRoutine('no-existe', input(), db())).toBeUndefined();
    });

    it('si el ejercicio no existe lanza error y conserva los datos anteriores', () => {
      const created = createRoutine(input({ name: 'Original', exercises: [ex(press), ex(remo)] }), db());

      expectValidation(
        () => updateRoutine(created.id, input({ name: 'Cambio', exercises: [ex(curl), ex('fantasma')] }), db()),
        'exerciseId',
        1,
      );

      const after = getRoutineById(created.id, db());
      expect(after?.name).toBe('Original');
      expect(after?.exercises.map((e) => e.exercise.id)).toEqual([press, remo]);
    });
  });

  describe('duplicateRoutine', () => {
    it('crea una copia propia (isFromCoach false) con nombre "<nombre> (copia)" por defecto', () => {
      const original = createRoutine(input({ name: 'Pierna', description: 'Lunes', isFromCoach: true }), db());

      const copy = duplicateRoutine(original.id, undefined, db());

      expect(copy).toMatchObject({ name: 'Pierna (copia)', description: 'Lunes', isFromCoach: false });
      expect(copy?.id).not.toBe(original.id);
    });

    it('usa el nombre indicado (recortado)', () => {
      const original = createRoutine(input(), db());
      expect(duplicateRoutine(original.id, '  Mi versión  ', db())?.name).toBe('Mi versión');
    });

    it('clona los ejercicios con ids nuevos, mismo orden y objetivos', () => {
      const original = createRoutine(
        input({ exercises: [ex(curl, { targetSets: 5, targetReps: '12-15', restSeconds: 45, notes: 'Lento' }), ex(press)] }),
        db(),
      );

      const copy = duplicateRoutine(original.id, undefined, db());
      const src = getRoutineById(original.id, db());

      expect(copy?.exercises.map((e) => e.exercise.id)).toEqual([curl, press]);
      expect(copy?.exercises[0]).toMatchObject({ targetSets: 5, targetReps: '12-15', restSeconds: 45, notes: 'Lento' });
      expect(copy?.exercises.map((e) => e.id)).not.toEqual(src?.exercises.map((e) => e.id));
      expect(copy?.exercises.every((e) => !src?.exercises.some((s) => s.id === e.id))).toBe(true);
    });

    it('no modifica la rutina original', () => {
      const original = createRoutine(input({ name: 'Intacta', isFromCoach: true }), db());
      const before = getRoutineById(original.id, db());

      duplicateRoutine(original.id, 'Otra', db());

      const after = getRoutineById(original.id, db());
      expect(after).toEqual(before);
      expect(count('routines')).toBe(2);
    });

    it('devuelve undefined si la rutina no existe', () => {
      expect(duplicateRoutine('no-existe', undefined, db())).toBeUndefined();
      expect(count('routines')).toBe(0);
    });
  });

  describe('deleteRoutine', () => {
    it('borra la rutina y sus ejercicios (CASCADE) y devuelve true', () => {
      const created = createRoutine(input(), db());

      expect(deleteRoutine(created.id, db())).toBe(true);
      expect(getRoutineById(created.id, db())).toBeUndefined();
      expect(count('routine_exercises')).toBe(0);
    });

    it('las sesiones del historial conservan nombre y quedan con routine_id null', () => {
      const created = createRoutine(input({ name: 'Pierna' }), db());
      const session = saveWorkoutSession(
        {
          routineId: created.id,
          name: 'Pierna',
          startedAt: new Date(T0),
          endedAt: new Date(T0 + 3_600_000),
          notes: null,
          sets: [{ exerciseId: press, exerciseOrder: 0, setNumber: 1, weightKg: 60, reps: 8, rpe: null }],
        },
        db(),
      );

      deleteRoutine(created.id, db());

      const row = db().select().from(workoutSessions).all().find((s) => s.id === session.id);
      expect(row?.name).toBe('Pierna');
      expect(row?.routineId).toBeNull();
    });

    it('devuelve false si la rutina no existía', () => {
      expect(deleteRoutine('no-existe', db())).toBe(false);
    });
  });

  describe('countRoutinesUsingExercise', () => {
    it('cuenta rutinas distintas que incluyen el ejercicio', () => {
      createRoutine(input({ name: 'A', exercises: [ex(press), ex(remo)] }), db());
      createRoutine(input({ name: 'B', exercises: [ex(press)] }), db());
      createRoutine(input({ name: 'C', exercises: [ex(curl)] }), db());

      expect(countRoutinesUsingExercise(press, db())).toBe(2);
      expect(countRoutinesUsingExercise(curl, db())).toBe(1);
    });

    it('devuelve 0 para un ejercicio sin uso', () => {
      createRoutine(input({ exercises: [ex(press)] }), db());
      expect(countRoutinesUsingExercise(plancha, db())).toBe(0);
    });
  });
});
