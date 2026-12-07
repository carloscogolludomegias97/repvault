/** @jest-environment node */
import { seedIfEmpty, seedRoutinesIfEmpty } from '@/db/seed';
import { createExercise, getExerciseById } from '@/db/repositories/exerciseRepository';
import { createRoutine, getRoutineById, updateRoutine } from '@/db/repositories/routineRepository';
import { saveWorkoutSession } from '@/db/repositories/workoutRepository';
import { exercises, routineExercises, routines, workoutSessions, workoutSets } from '@/db/schema';
import { createTestDb, type TestDb } from '@/db/testing/createTestDb';
import {
  applyBackup,
  BACKUP_FORMAT_VERSION,
  backupFileName,
  buildBackup,
  parseBackup,
  type BackupFile,
} from '@/services/backup/backupService';

const NOW = new Date('2026-12-07T10:00:00.000Z');
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

type Raw = Record<string, unknown>;
type RawData = Record<string, Raw[]>;

/** Copia JSON "cruda" (sin validar) para mutarla en los tests de validación. */
function rawOf(backup: BackupFile): Raw {
  return JSON.parse(JSON.stringify(backup)) as Raw;
}
const dataOf = (raw: Raw) => raw.data as RawData;

const byId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));

/** Datos ordenados por id, para comparar bases de datos sin depender del orden de inserción. */
function sortedData(backup: BackupFile) {
  const d = backup.data;
  return {
    exercises: byId(d.exercises),
    routines: byId(d.routines),
    routineExercises: byId(d.routineExercises),
    workoutSessions: byId(d.workoutSessions),
    workoutSets: byId(d.workoutSets),
  };
}

/** Datos de ejemplo: biblioteca, rutina, sesión terminada y una sesión en curso con booleanos/nulls. */
function seedSample(t: TestDb) {
  const sentadilla = createExercise(
    {
      name: 'Sentadilla',
      muscleGroup: 'legs',
      equipment: 'Barra olímpica',
      coachNotes: 'Espalda neutra',
      videoUrl: 'https://example.com/sentadilla',
      isFromCoach: true,
    },
    t.db,
  );
  const remo = createExercise({ name: 'Remo con mancuerna', muscleGroup: 'back', isFromCoach: false }, t.db);

  const rutina = createRoutine(
    {
      name: 'Día A',
      description: 'Pierna y espalda',
      exercises: [
        { exerciseId: sentadilla.id, targetSets: 3, targetReps: '8-10', restSeconds: 90 },
        { exerciseId: remo.id, targetSets: 3, targetReps: '10', restSeconds: 60, notes: 'Codo pegado' },
      ],
    },
    t.db,
  );

  const sesion = saveWorkoutSession(
    {
      routineId: rutina.id,
      name: 'Día A',
      startedAt: new Date('2026-12-01T10:00:00Z'),
      endedAt: new Date('2026-12-01T11:00:00Z'),
      notes: 'Buena sesión',
      sets: [
        { exerciseId: sentadilla.id, exerciseOrder: 0, setNumber: 1, weightKg: 60, reps: 8, rpe: 7.5 },
        { exerciseId: sentadilla.id, exerciseOrder: 0, setNumber: 2, weightKg: 62.5, reps: 8, rpe: null },
        { exerciseId: remo.id, exerciseOrder: 1, setNumber: 1, weightKg: 20, reps: 10, rpe: null },
      ],
    },
    t.db,
  );

  // Sesión en curso: sin fecha de fin, con `synced_to_health = 1` y una serie no completada.
  t.db
    .insert(workoutSessions)
    .values({
      id: 'sesion-en-curso',
      routineId: null,
      name: 'En curso',
      startedAt: new Date('2026-12-06T18:00:00Z'),
      endedAt: null,
      syncedToHealth: true,
    })
    .run();
  t.db
    .insert(workoutSets)
    .values({
      id: 'serie-pendiente',
      sessionId: 'sesion-en-curso',
      exerciseId: sentadilla.id,
      exerciseOrder: 0,
      setNumber: 1,
      weightKg: 0,
      reps: 0,
      rpe: null,
      completed: false,
    })
    .run();

  return { sentadilla, remo, rutina, sesion };
}

describe('backupFileName', () => {
  it('genera repvault-backup-YYYY-MM-DD.json con fecha local y ceros a la izquierda', () => {
    expect(backupFileName(new Date(2026, 0, 5, 9, 30))).toBe('repvault-backup-2026-01-05.json');
    expect(backupFileName(new Date(2026, 11, 31, 23, 59))).toBe('repvault-backup-2026-12-31.json');
  });

  it('usa la fecha actual por defecto', () => {
    expect(backupFileName()).toMatch(/^repvault-backup-\d{4}-\d{2}-\d{2}\.json$/);
  });
});

describe('buildBackup', () => {
  let t: TestDb;

  beforeEach(() => {
    t = createTestDb();
  });

  afterEach(() => {
    t.close();
  });

  it('incluye versión 1, exportedAt ISO y las 5 tablas', () => {
    seedSample(t);
    const backup = buildBackup(t.db, NOW);

    expect(backup.version).toBe(BACKUP_FORMAT_VERSION);
    expect(backup.version).toBe(1);
    expect(backup.exportedAt).toBe('2026-12-07T10:00:00.000Z');
    expect(Object.keys(backup.data).sort()).toEqual(
      ['exercises', 'routineExercises', 'routines', 'workoutSessions', 'workoutSets'].sort(),
    );
    expect(backup.data.exercises).toHaveLength(2);
    expect(backup.data.routines).toHaveLength(1);
    expect(backup.data.routineExercises).toHaveLength(2);
    expect(backup.data.workoutSessions).toHaveLength(2);
    expect(backup.data.workoutSets).toHaveLength(4);
  });

  it('serializa las fechas como cadenas ISO 8601', () => {
    seedSample(t);
    const { data } = buildBackup(t.db, NOW);

    for (const row of [...data.exercises, ...data.routines]) {
      expect(row.createdAt).toMatch(ISO_RE);
      expect(row.updatedAt).toMatch(ISO_RE);
    }
    const finished = data.workoutSessions.find((s) => s.id !== 'sesion-en-curso');
    expect(finished?.startedAt).toBe('2026-12-01T10:00:00.000Z');
    expect(finished?.endedAt).toBe('2026-12-01T11:00:00.000Z');
  });

  it('conserva booleanos y nulls', () => {
    seedSample(t);
    const { data } = buildBackup(t.db, NOW);

    const sentadilla = data.exercises.find((e) => e.name === 'Sentadilla');
    const remo = data.exercises.find((e) => e.name === 'Remo con mancuerna');
    expect(sentadilla).toMatchObject({ isFromCoach: true, equipment: 'Barra olímpica', videoUrl: expect.any(String) });
    expect(remo).toMatchObject({ isFromCoach: false, equipment: null, coachNotes: null, videoUrl: null });

    const enCurso = data.workoutSessions.find((s) => s.id === 'sesion-en-curso');
    expect(enCurso).toMatchObject({ endedAt: null, durationSeconds: null, routineId: null, syncedToHealth: true });

    const pendiente = data.workoutSets.find((s) => s.id === 'serie-pendiente');
    expect(pendiente).toMatchObject({ completed: false, rpe: null });

    const completada = data.workoutSets.find((s) => s.weightKg === 60);
    expect(completada).toMatchObject({ completed: true, rpe: 7.5 });
  });

  it('exporta los datos de seed (ejercicios y rutinas de ejemplo)', () => {
    seedIfEmpty(t.db);
    seedRoutinesIfEmpty(t.db);
    const backup = buildBackup(t.db, NOW);

    expect(backup.data.exercises.length).toBeGreaterThan(0);
    expect(backup.data.routines.length).toBeGreaterThan(0);
    expect(backup.data.routineExercises.length).toBeGreaterThan(0);
    expect(backup.data.exercises.every((e) => typeof e.isFromCoach === 'boolean')).toBe(true);
  });

  it('exporta una BD vacía sin filas', () => {
    const backup = buildBackup(t.db, NOW);
    expect(sortedData(backup)).toEqual({
      exercises: [],
      routines: [],
      routineExercises: [],
      workoutSessions: [],
      workoutSets: [],
    });
  });
});

describe('parseBackup (válidos)', () => {
  let source: TestDb;

  beforeEach(() => {
    source = createTestDb();
    seedSample(source);
  });

  afterEach(() => {
    source.close();
  });

  it('acepta el texto JSON', () => {
    const text = JSON.stringify(buildBackup(source.db, NOW));
    const result = parseBackup(text);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.backup.data.exercises).toHaveLength(2);
  });

  it('acepta un objeto ya parseado', () => {
    const result = parseBackup(rawOf(buildBackup(source.db, NOW)));
    expect(result.ok).toBe(true);
  });

  it('round trip: parseBackup(JSON.stringify(buildBackup())) reproduce los datos', () => {
    const original = buildBackup(source.db, NOW);
    const result = parseBackup(JSON.stringify(original));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(sortedData(result.backup)).toEqual(sortedData(original));
    expect(result.backup.exportedAt).toBe(original.exportedAt);
    expect(result.backup.version).toBe(1);
  });

  it('acepta referencias a padres que solo existen en la BD', () => {
    // Biblioteca en la BD destino; el archivo no trae ejercicios pero sí rutinas y series.
    const target = createTestDb();
    try {
      const onlyExercises = { ...buildBackup(source.db, NOW), data: emptyData() };
      onlyExercises.data.exercises = buildBackup(source.db, NOW).data.exercises;
      applyBackup(onlyExercises, target.db);

      const full = rawOf(buildBackup(source.db, NOW));
      dataOf(full).exercises = [];
      const result = parseBackup(full, target.db);

      expect(result.ok).toBe(true);
    } finally {
      target.close();
    }
  });
});

function emptyData(): BackupFile['data'] {
  return { exercises: [], routines: [], routineExercises: [], workoutSessions: [], workoutSets: [] };
}

describe('parseBackup (inválidos)', () => {
  let source: TestDb;
  let target: TestDb;

  /** Copia válida de la BD de origen, lista para mutar. */
  const base = (): Raw => rawOf(buildBackup(source.db, NOW));

  /** Comprueba que devuelve ok:false con un mensaje en español no vacío (y que no lanza). */
  function expectInvalid(input: unknown, pattern?: RegExp) {
    let result: ReturnType<typeof parseBackup> | undefined;
    expect(() => {
      result = parseBackup(input, target.db);
    }).not.toThrow();
    expect(result?.ok).toBe(false);
    if (result && !result.ok) {
      expect(result.error.trim().length).toBeGreaterThan(0);
      if (pattern) expect(result.error).toMatch(pattern);
    }
  }

  beforeEach(() => {
    source = createTestDb();
    target = createTestDb();
    seedSample(source);
  });

  afterEach(() => {
    source.close();
    target.close();
  });

  it('rechaza JSON malformado', () => {
    expectInvalid('{"version": 1, "data": ', /JSON válido/);
  });

  it('rechaza entradas que no son objetos (array, string, null, número)', () => {
    expectInvalid('[1, 2, 3]');
    expectInvalid('"hola"');
    expectInvalid(null);
    expectInvalid(42);
  });

  it('rechaza una copia sin "data"', () => {
    const raw = base();
    delete raw.data;
    expectInvalid(raw, /data/);
  });

  it('rechaza si falta una lista de tabla', () => {
    const raw = base();
    delete dataOf(raw).routines;
    expectInvalid(raw, /"routines"/);
  });

  it('rechaza si una tabla no es un array', () => {
    const raw = base();
    dataOf(raw).exercises = {} as unknown as Raw[];
    expectInvalid(raw, /"exercises"/);
  });

  it('rechaza versiones futuras y pide actualizar la app', () => {
    const raw = base();
    raw.version = 2;
    expectInvalid(raw, /Actualiza RepVault/);
  });

  it('rechaza la versión 0 y versiones en texto', () => {
    const zero = base();
    zero.version = 0;
    expectInvalid(zero, /no soportada/);

    const text = base();
    text.version = '1';
    expectInvalid(text, /versión/);
  });

  it('rechaza un ejercicio con id vacío', () => {
    const raw = base();
    dataOf(raw).exercises[0].id = '';
    expectInvalid(raw, /"id"/);
  });

  it('rechaza un grupo muscular no válido', () => {
    const raw = base();
    dataOf(raw).exercises[0].muscleGroup = 'brazos-raros';
    expectInvalid(raw, /muscleGroup/);
  });

  it('rechaza un número no finito', () => {
    const backup = buildBackup(source.db, NOW);
    backup.data.workoutSets[0] = { ...backup.data.workoutSets[0], weightKg: Infinity };
    expectInvalid(backup, /weightKg.*finito/);
  });

  it('rechaza una fecha no válida', () => {
    const raw = base();
    dataOf(raw).exercises[0].createdAt = 'no-es-una-fecha';
    expectInvalid(raw, /ISO 8601/);
  });

  it('rechaza ids duplicados dentro de una tabla', () => {
    const raw = base();
    const d = dataOf(raw);
    d.exercises.push({ ...d.exercises[0] });
    expectInvalid(raw, /duplicado/);
  });

  it('rechaza una serie que referencia un ejercicio que no está ni en el archivo ni en la BD', () => {
    const raw = base();
    dataOf(raw).workoutSets[0].exerciseId = 'ejercicio-fantasma';
    expectInvalid(raw, /ejercicio "ejercicio-fantasma" no existe/);
  });

  it('rechaza un ejercicio de rutina que referencia una rutina inexistente', () => {
    const raw = base();
    dataOf(raw).routineExercises[0].routineId = 'rutina-fantasma';
    expectInvalid(raw, /rutina "rutina-fantasma" no existe/);
  });
});

describe('applyBackup', () => {
  let source: TestDb;
  let target: TestDb;

  beforeEach(() => {
    source = createTestDb();
    target = createTestDb();
    seedSample(source);
  });

  afterEach(() => {
    source.close();
    target.close();
  });

  it('round trip exacto: exportar de A e importar en B deja B igual que A', () => {
    const backup = parseBackup(JSON.stringify(buildBackup(source.db, NOW)));
    if (!backup.ok) throw new Error(backup.error);

    applyBackup(backup.backup, target.db);

    expect(sortedData(buildBackup(target.db, NOW))).toEqual(sortedData(buildBackup(source.db, NOW)));
  });

  it('es idempotente: importar dos veces no duplica filas', () => {
    const backup = buildBackup(source.db, NOW);

    const first = applyBackup(backup, target.db);
    const afterFirst = sortedData(buildBackup(target.db, NOW));
    const second = applyBackup(backup, target.db);

    expect(second).toEqual(first);
    expect(sortedData(buildBackup(target.db, NOW))).toEqual(afterFirst);
    expect(target.sqlite.prepare('SELECT COUNT(*) AS n FROM exercises').get()).toEqual({ n: 2 });
    expect(target.sqlite.prepare('SELECT COUNT(*) AS n FROM workout_sets').get()).toEqual({ n: 4 });
  });

  it('upsert: sobrescribe una fila existente con el mismo id', () => {
    const backup = buildBackup(source.db, NOW);
    applyBackup(backup, target.db);

    const renamed = JSON.parse(JSON.stringify(backup)) as BackupFile;
    const sentadilla = renamed.data.exercises.find((e) => e.name === 'Sentadilla');
    if (!sentadilla) throw new Error('falta Sentadilla en el fixture');
    sentadilla.name = 'Sentadilla con barra (renombrada)';
    sentadilla.coachNotes = 'Nueva nota';

    applyBackup(renamed, target.db);

    const stored = getExerciseById(sentadilla.id, target.db);
    expect(stored?.name).toBe('Sentadilla con barra (renombrada)');
    expect(stored?.coachNotes).toBe('Nueva nota');
    expect(target.sqlite.prepare('SELECT COUNT(*) AS n FROM exercises').get()).toEqual({ n: 2 });
  });

  it('merge: conserva las filas locales que no están en el archivo', () => {
    const local = createExercise({ name: 'Solo local', muscleGroup: 'arms' }, target.db);

    applyBackup(buildBackup(source.db, NOW), target.db);

    expect(getExerciseById(local.id, target.db)?.name).toBe('Solo local');
    expect(buildBackup(target.db, NOW).data.exercises).toHaveLength(3);
  });

  it('devuelve el recuento correcto de filas', () => {
    const summary = applyBackup(buildBackup(source.db, NOW), target.db);

    expect(summary).toEqual({
      exercises: 2,
      routines: 1,
      routineExercises: 2,
      workoutSessions: 2,
      workoutSets: 4,
    });
  });

  it('es transaccional: si falla a mitad, no inserta nada del archivo', () => {
    const broken = buildBackup(source.db, NOW);
    // El último INSERT (workout_sets) falla por FK: el ejercicio no existe en el archivo ni en la BD.
    broken.data.workoutSets = [{ ...broken.data.workoutSets[0], exerciseId: 'ejercicio-inexistente' }];

    expect(() => applyBackup(broken, target.db)).toThrow(/no se ha modificado ningún dato/);

    expect(buildBackup(target.db, NOW).data).toEqual({
      exercises: [],
      routines: [],
      routineExercises: [],
      workoutSessions: [],
      workoutSets: [],
    });
  });

  it('no altera una BD con datos locales si la importación falla', () => {
    const local = createExercise({ name: 'Local intacto', muscleGroup: 'core' }, target.db);
    const before = sortedData(buildBackup(target.db, NOW));

    const broken = buildBackup(source.db, NOW);
    broken.data.workoutSets = [{ ...broken.data.workoutSets[0], exerciseId: 'ejercicio-inexistente' }];

    expect(() => applyBackup(broken, target.db)).toThrow();
    expect(sortedData(buildBackup(target.db, NOW))).toEqual(before);
    expect(getExerciseById(local.id, target.db)?.name).toBe('Local intacto');
  });

  it('importa más de 50 filas por tabla (troceado en lotes)', () => {
    for (let i = 0; i < 120; i++) {
      createExercise({ name: `Ejercicio ${String(i).padStart(3, '0')}`, muscleGroup: 'core' }, source.db);
    }
    const backup = buildBackup(source.db, NOW);

    const summary = applyBackup(backup, target.db);

    expect(summary.exercises).toBe(backup.data.exercises.length);
    expect(backup.data.exercises.length).toBeGreaterThan(120);
    expect(target.db.select().from(exercises).all()).toHaveLength(backup.data.exercises.length);
  });

  it('restaurar una rutina editada en local reemplaza su composición sin duplicar ejercicios', () => {
    const backup = buildBackup(source.db, NOW);
    applyBackup(backup, target.db);
    const routineId = backup.data.routines[0].id;
    const before = getRoutineById(routineId, target.db);
    if (!before) throw new Error('falta la rutina importada');

    // Editar en local regenera los ids de routine_exercises (updateRoutine reescribe la lista).
    updateRoutine(
      routineId,
      {
        name: before.name,
        description: before.description,
        isFromCoach: before.isFromCoach,
        exercises: [...before.exercises].reverse().map((e) => ({
          exerciseId: e.exercise.id,
          targetSets: 5,
          targetReps: '5',
          restSeconds: 60,
          notes: null,
        })),
      },
      target.db,
    );

    applyBackup(backup, target.db);

    const restored = getRoutineById(routineId, target.db);
    const expected = byId(backup.data.routineExercises).map((r) => ({ id: r.id, exerciseId: r.exerciseId }));
    expect(byId(restored?.exercises ?? []).map((r) => ({ id: r.id, exerciseId: r.exercise.id }))).toEqual(expected);
    const exerciseIds = (restored?.exercises ?? []).map((e) => e.exercise.id);
    expect(new Set(exerciseIds).size).toBe(exerciseIds.length);
  });

  it('no toca la composición de rutinas locales que no están en el archivo', () => {
    const local = createExercise({ name: 'Local', muscleGroup: 'arms' }, target.db);
    const mine = createRoutine(
      { name: 'Mía', exercises: [{ exerciseId: local.id, targetSets: 3, targetReps: '10', restSeconds: 90 }] },
      target.db,
    );

    applyBackup(buildBackup(source.db, NOW), target.db);

    expect(getRoutineById(mine.id, target.db)?.exercises.map((e) => e.exercise.id)).toEqual([local.id]);
  });

  it('las tablas de referencia siguen existiendo tras importar (sin borrar rutinas locales)', () => {
    applyBackup(buildBackup(source.db, NOW), target.db);
    expect(target.db.select().from(routines).all()).toHaveLength(1);
    expect(target.db.select().from(routineExercises).all()).toHaveLength(2);
    expect(target.db.select().from(workoutSessions).all()).toHaveLength(2);
  });
});
