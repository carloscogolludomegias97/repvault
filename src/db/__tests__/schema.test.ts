/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { exercises, routineExercises, routines, workoutSessions, workoutSets } from '../schema';
import { createTestDb, type TestDb } from '../testing/createTestDb';

describe('esquema de base de datos', () => {
  let testDb: TestDb;

  beforeEach(() => {
    testDb = createTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  it('crea todas las tablas mediante las migraciones', () => {
    const rows = testDb.sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as { name: string }[];
    const names = rows.map((row) => row.name);

    expect(names).toEqual(
      expect.arrayContaining([
        'exercises',
        'routines',
        'routine_exercises',
        'workout_sessions',
        'workout_sets',
      ]),
    );
  });

  it('aplica valores por defecto (UUID, booleanos y timestamps)', () => {
    const { db } = testDb;
    const exercise = db
      .insert(exercises)
      .values({ name: 'Sentadilla', muscleGroup: 'legs' })
      .returning()
      .get();

    expect(exercise.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(exercise.isFromCoach).toBe(true);
    expect(exercise.createdAt).toBeInstanceOf(Date);
  });

  it('borra en cascada routine_exercises al borrar una rutina', () => {
    const { db } = testDb;
    const exercise = db
      .insert(exercises)
      .values({ name: 'Press banca', muscleGroup: 'chest' })
      .returning()
      .get();
    const routine = db.insert(routines).values({ name: 'Empuje' }).returning().get();
    db.insert(routineExercises)
      .values({ routineId: routine.id, exerciseId: exercise.id, orderIndex: 0 })
      .run();

    expect(db.select().from(routineExercises).all()).toHaveLength(1);

    db.delete(routines).where(eq(routines.id, routine.id)).run();

    expect(db.select().from(routineExercises).all()).toHaveLength(0);
    expect(db.select().from(exercises).all()).toHaveLength(1);
  });

  it('impide borrar un ejercicio con series registradas (RESTRICT)', () => {
    const { db } = testDb;
    const exercise = db
      .insert(exercises)
      .values({ name: 'Peso muerto', muscleGroup: 'back' })
      .returning()
      .get();
    const session = db.insert(workoutSessions).values({ name: 'Lunes' }).returning().get();
    db.insert(workoutSets)
      .values({ sessionId: session.id, exerciseId: exercise.id, setNumber: 1, weightKg: 100, reps: 5 })
      .run();

    expect(() => db.delete(exercises).where(eq(exercises.id, exercise.id)).run()).toThrow(
      /FOREIGN KEY/,
    );
  });
});
