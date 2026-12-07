/** @jest-environment node */
/**
 * Migraciones incrementales sobre datos existentes: aplica 0000+0001, inserta datos de Fase 2
 * y después 0002 (rebuild de `routine_exercises`), igual que el migrador de Drizzle
 * (todas las sentencias dentro de una transacción y con `foreign_keys = ON`, como en la app).
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS_FOLDER = path.resolve(__dirname, '../../../drizzle');

function applyMigration(sqlite: Database.Database, tag: string): void {
  const file = fs.readFileSync(path.join(MIGRATIONS_FOLDER, `${tag}.sql`), 'utf8');
  const statements = file
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);
  sqlite.transaction(() => {
    for (const statement of statements) sqlite.exec(statement);
  })();
}

describe('migración 0002_routines_builder', () => {
  let sqlite: Database.Database;

  beforeEach(() => {
    sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    applyMigration(sqlite, '0000_init');
    applyMigration(sqlite, '0001_workout_player');

    sqlite.exec(`
      INSERT INTO exercises (id, name, muscle_group) VALUES ('e1', 'Sentadilla', 'legs'), ('e2', 'Press banca', 'chest');
      INSERT INTO routines (id, name) VALUES ('r1', 'Pierna');
      INSERT INTO routine_exercises (id, routine_id, exercise_id, order_index, target_sets, target_reps, rest_seconds, notes)
        VALUES ('re1', 'r1', 'e1', 0, 4, 8, 120, 'Profunda'), ('re2', 'r1', 'e2', 1, 3, 12, 90, NULL);
      INSERT INTO workout_sessions (id, routine_id, name, ended_at) VALUES ('s1', 'r1', 'Pierna', unixepoch());
      INSERT INTO workout_sets (id, session_id, exercise_id, exercise_order, set_number, weight_kg, reps, completed)
        VALUES ('w1', 's1', 'e1', 0, 1, 100, 8, 1);
    `);
  });

  afterEach(() => {
    sqlite.close();
  });

  it('conserva las filas y convierte target_reps a texto', () => {
    applyMigration(sqlite, '0002_routines_builder');

    const rows = sqlite
      .prepare(
        'SELECT id, routine_id, exercise_id, order_index, target_sets, target_reps, typeof(target_reps) AS t, rest_seconds, notes FROM routine_exercises ORDER BY order_index',
      )
      .all();
    expect(rows).toEqual([
      { id: 're1', routine_id: 'r1', exercise_id: 'e1', order_index: 0, target_sets: 4, target_reps: '8', t: 'text', rest_seconds: 120, notes: 'Profunda' },
      { id: 're2', routine_id: 'r1', exercise_id: 'e2', order_index: 1, target_sets: 3, target_reps: '12', t: 'text', rest_seconds: 90, notes: null },
    ]);
    // El rebuild no toca el resto de tablas ni el historial.
    expect(sqlite.prepare('SELECT routine_id FROM workout_sessions').all()).toEqual([{ routine_id: 'r1' }]);
    expect(sqlite.prepare('SELECT count(*) AS n FROM workout_sets').get()).toEqual({ n: 1 });
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('recrea índices, default de texto y claves foráneas con CASCADE', () => {
    applyMigration(sqlite, '0002_routines_builder');

    const indexes = (
      sqlite.prepare("PRAGMA index_list('routine_exercises')").all() as { name: string }[]
    ).map((i) => i.name);
    expect(indexes).toEqual(
      expect.arrayContaining(['routine_exercises_routine_order_idx', 'routine_exercises_exercise_idx']),
    );

    const col = (sqlite.prepare("PRAGMA table_info('routine_exercises')").all() as {
      name: string;
      type: string;
      dflt_value: string | null;
    }[]).find((c) => c.name === 'target_reps');
    expect(col).toMatchObject({ type: 'TEXT', dflt_value: "'10'" });

    sqlite.exec("INSERT INTO routine_exercises (id, routine_id, exercise_id, order_index) VALUES ('re3', 'r1', 'e2', 2)");
    expect(sqlite.prepare("SELECT target_reps FROM routine_exercises WHERE id = 're3'").get()).toEqual({
      target_reps: '10',
    });

    sqlite.exec("DELETE FROM routines WHERE id = 'r1'");
    expect(sqlite.prepare('SELECT count(*) AS n FROM routine_exercises').get()).toEqual({ n: 0 });
    expect(sqlite.prepare('SELECT routine_id FROM workout_sessions').all()).toEqual([{ routine_id: null }]);
  });
});
