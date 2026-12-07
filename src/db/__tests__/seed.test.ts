/** @jest-environment node */
import { createRoutine, getAllRoutines, getRoutineById } from '../repositories/routineRepository';
import { exercises, MUSCLE_GROUPS, routines } from '../schema';
import {
  runInitialSeed,
  SEED_EXERCISES,
  SEED_EXERCISES_FLAG_KEY,
  SEED_ROUTINES,
  SEED_ROUTINES_FLAG_KEY,
  seedIfEmpty,
  seedRoutinesIfEmpty,
} from '../seed';
import { createTestDb, type TestDb } from '../testing/createTestDb';
import { parseTargetReps, normalizeTargetReps } from '@/utils/routine';
import { ROUTINE_LIMITS } from '@/types/routine';
import { createMemoryStorage } from '@/store/persistStorage';

describe('seedIfEmpty', () => {
  let testDb: TestDb;

  beforeEach(() => {
    testDb = createTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  it('inserta los ejercicios de ejemplo en una base vacía', () => {
    const inserted = seedIfEmpty(testDb.db);

    expect(inserted).toBe(SEED_EXERCISES.length);
    expect(inserted).toBeGreaterThanOrEqual(9);
    expect(testDb.db.select().from(exercises).all()).toHaveLength(inserted);
  });

  it('cubre varios grupos musculares con datos válidos', () => {
    seedIfEmpty(testDb.db);
    const rows = testDb.db.select().from(exercises).all();

    const groups = new Set(rows.map((row) => row.muscleGroup));
    expect(groups.size).toBeGreaterThanOrEqual(6);
    for (const row of rows) {
      expect(MUSCLE_GROUPS).toContain(row.muscleGroup);
      expect(row.name.trim()).toBe(row.name);
      expect(row.name.length).toBeGreaterThan(0);
    }
  });

  it('todos los ejercicios de ejemplo tienen notas técnicas detalladas', () => {
    seedIfEmpty(testDb.db);
    const rows = testDb.db.select().from(exercises).all();

    for (const row of rows) {
      expect(row.coachNotes?.trim().length ?? 0).toBeGreaterThan(200);
    }
  });

  it('los vídeos, si existen, son URLs https', () => {
    seedIfEmpty(testDb.db);
    const withVideo = testDb.db
      .select()
      .from(exercises)
      .all()
      .filter((row) => row.videoUrl !== null);

    expect(withVideo.length).toBeGreaterThan(0);
    for (const row of withVideo) {
      expect(row.videoUrl).toMatch(/^https:\/\/www\.youtube\.com\//);
    }
  });

  it('no duplica datos en una segunda llamada y devuelve 0', () => {
    const first = seedIfEmpty(testDb.db);
    const second = seedIfEmpty(testDb.db);

    expect(first).toBeGreaterThan(0);
    expect(second).toBe(0);
    expect(testDb.db.select().from(exercises).all()).toHaveLength(first);
  });

  it('no inserta nada si la biblioteca ya tiene ejercicios del usuario', () => {
    testDb.sqlite
      .prepare(
        "INSERT INTO exercises (id, name, muscle_group) VALUES ('propio', 'Mi ejercicio', 'core')",
      )
      .run();

    expect(seedIfEmpty(testDb.db)).toBe(0);
    expect(testDb.db.select().from(exercises).all()).toHaveLength(1);
  });
});

describe('seedRoutinesIfEmpty', () => {
  let testDb: TestDb;
  const db = () => testDb.db;
  const count = (table: 'routines' | 'routine_exercises') =>
    (testDb.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

  beforeEach(() => {
    testDb = createTestDb();
    seedIfEmpty(db());
  });

  afterEach(() => {
    testDb.close();
  });

  const byName = (name: string) => db().select().from(routines).all().find((r) => r.name === name);

  it('crea las dos rutinas de la entrenadora', () => {
    expect(seedRoutinesIfEmpty(db())).toBe(SEED_ROUTINES.length);
    expect(SEED_ROUTINES).toHaveLength(2);

    const rows = db().select().from(routines).all();
    expect(rows.map((r) => r.name).sort()).toEqual(
      ['Tren Inferior — Entrenadora', 'Tren Superior — Entrenadora'].sort(),
    );
    expect(rows.every((r) => r.isFromCoach)).toBe(true);
    expect(rows.every((r) => (r.description ?? '').length > 0)).toBe(true);
  });

  it('resuelve los ejercicios por nombre, en el orden definido', () => {
    seedRoutinesIfEmpty(db());

    const upper = byName('Tren Superior — Entrenadora');
    const detail = upper && getRoutineById(upper.id, db());
    expect(detail?.exercises.map((e) => e.exercise.name)).toEqual([
      'Press banca',
      'Remo con mancuerna a una mano',
      'Press militar con mancuernas',
      'Dominadas',
      'Curl de bíceps en polea',
    ]);
    expect(detail?.exercises.map((e) => e.orderIndex)).toEqual([0, 1, 2, 3, 4]);

    const lower = byName('Tren Inferior — Entrenadora');
    expect(lower && getRoutineById(lower.id, db())?.exercises.map((e) => e.exercise.name)).toEqual([
      'Sentadilla trasera con barra',
      'Peso muerto rumano',
      'Hip thrust',
      'Plancha frontal',
    ]);
  });

  it('aplica series, repeticiones y descansos de la definición (valores válidos)', () => {
    seedRoutinesIfEmpty(db());

    for (const seed of SEED_ROUTINES) {
      const row = byName(seed.name);
      const detail = row && getRoutineById(row.id, db());
      expect(detail?.exercises).toHaveLength(seed.exercises.length);

      seed.exercises.forEach((expected, i) => {
        const actual = detail?.exercises[i];
        expect(actual).toMatchObject({
          targetSets: expected.targetSets,
          targetReps: expected.targetReps,
          restSeconds: expected.restSeconds,
        });
        expect(normalizeTargetReps(expected.targetReps)).toBe(expected.targetReps);
        expect(parseTargetReps(expected.targetReps)).not.toBeNull();
        expect(expected.targetSets).toBeGreaterThanOrEqual(ROUTINE_LIMITS.minSets);
        expect(expected.targetSets).toBeLessThanOrEqual(ROUTINE_LIMITS.maxSets);
        expect(expected.restSeconds).toBeGreaterThanOrEqual(60);
        expect(expected.restSeconds).toBeLessThanOrEqual(180);
      });
    }
  });

  it('todos los nombres de ejercicio de las rutinas existen en SEED_EXERCISES', () => {
    const names = new Set(SEED_EXERCISES.map((e) => e.name));
    for (const seed of SEED_ROUTINES) {
      for (const e of seed.exercises) expect(names.has(e.exerciseName)).toBe(true);
    }
  });

  it('es idempotente: una segunda llamada no crea nada', () => {
    const first = seedRoutinesIfEmpty(db());
    const second = seedRoutinesIfEmpty(db());

    expect(first).toBe(2);
    expect(second).toBe(0);
    expect(count('routines')).toBe(2);
    expect(count('routine_exercises')).toBe(9);
  });

  it('no inserta nada si ya existe alguna rutina (aunque sea del usuario)', () => {
    createRoutine(
      {
        name: 'Mi rutina',
        exercises: [
          {
            exerciseId: db().select().from(exercises).all()[0]!.id,
            targetSets: 3,
            targetReps: '10',
            restSeconds: 90,
          },
        ],
      },
      db(),
    );

    expect(seedRoutinesIfEmpty(db())).toBe(0);
    expect(count('routines')).toBe(1);
    expect(getAllRoutines({}, db()).map((r) => r.name)).toEqual(['Mi rutina']);
  });

  it('omite los ejercicios que no existen y conserva el resto de la rutina', () => {
    testDb.sqlite.prepare("DELETE FROM exercises WHERE name = 'Hip thrust'").run();

    expect(seedRoutinesIfEmpty(db())).toBe(2);

    const lower = byName('Tren Inferior — Entrenadora');
    const names = lower && getRoutineById(lower.id, db())?.exercises.map((e) => e.exercise.name);
    expect(names).toEqual(['Sentadilla trasera con barra', 'Peso muerto rumano', 'Plancha frontal']);
    expect(count('routine_exercises')).toBe(8);
  });

  it('no crea una rutina si ninguno de sus ejercicios existe', () => {
    for (const name of ['Sentadilla trasera con barra', 'Peso muerto rumano', 'Hip thrust', 'Plancha frontal']) {
      testDb.sqlite.prepare('DELETE FROM exercises WHERE name = ?').run(name);
    }

    expect(seedRoutinesIfEmpty(db())).toBe(1);
    expect(byName('Tren Superior — Entrenadora')).toBeDefined();
    expect(byName('Tren Inferior — Entrenadora')).toBeUndefined();
  });

  it('sin ejercicios en la biblioteca no crea rutinas', () => {
    testDb.sqlite.prepare('DELETE FROM exercises').run();

    expect(seedRoutinesIfEmpty(db())).toBe(0);
    expect(count('routines')).toBe(0);
    expect(count('routine_exercises')).toBe(0);
    expect(testDb.sqlite.prepare('SELECT COUNT(*) AS n FROM routine_exercises').get()).toEqual({ n: 0 });
  });
});


describe('runInitialSeed (una sola vez por instalación)', () => {
  let testDb: TestDb;
  const countRows = (table: 'exercises' | 'routines') =>
    (testDb.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

  beforeEach(() => {
    testDb = createTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  it('siembra ejercicios y rutinas en el primer arranque y escribe ambas marcas', () => {
    const storage = createMemoryStorage();

    runInitialSeed(storage, testDb.db);

    expect(countRows('exercises')).toBe(SEED_EXERCISES.length);
    expect(countRows('routines')).toBe(SEED_ROUTINES.length);
    expect(storage.data.get(SEED_EXERCISES_FLAG_KEY)).toBe('1');
    expect(storage.data.get(SEED_ROUTINES_FLAG_KEY)).toBe('1');
  });

  it('si la usuaria borra todos los ejemplos, no reaparecen en el siguiente arranque', () => {
    const storage = createMemoryStorage();
    runInitialSeed(storage, testDb.db);

    testDb.db.delete(routines).run();
    testDb.db.delete(exercises).run();
    runInitialSeed(storage, testDb.db);

    expect(countRows('exercises')).toBe(0);
    expect(countRows('routines')).toBe(0);
  });

  it('instalación previa sin marca de ejercicios: no duplica la biblioteca existente', () => {
    seedIfEmpty(testDb.db);
    const storage = createMemoryStorage({ [SEED_ROUTINES_FLAG_KEY]: '1' });

    runInitialSeed(storage, testDb.db);

    expect(countRows('exercises')).toBe(SEED_EXERCISES.length);
    expect(countRows('routines')).toBe(0);
    expect(storage.data.get(SEED_EXERCISES_FLAG_KEY)).toBe('1');
  });
});
