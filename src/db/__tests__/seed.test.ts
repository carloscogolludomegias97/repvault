/** @jest-environment node */
import { exercises, MUSCLE_GROUPS } from '../schema';
import { SEED_EXERCISES, seedIfEmpty } from '../seed';
import { createTestDb, type TestDb } from '../testing/createTestDb';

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
