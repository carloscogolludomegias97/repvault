import { and, asc, count, countDistinct, eq, inArray, sql, type SQL } from 'drizzle-orm';

import { db as appDb, type AppDatabase } from '@/db/client';
import { exercises, routineExercises, routines } from '@/db/schema';
import {
  RoutineValidationError,
  type NormalizedRoutineInput,
  type RoutineDetail,
  type RoutineFilters,
  type RoutineInput,
  type RoutineSummary,
} from '@/types/routine';
import { copyRoutineName, topMuscleGroups, validateRoutineInput } from '@/utils/routine';

type Tx = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];
type Executor = AppDatabase | Tx;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Lista de rutinas (2 consultas como máximo: agregado + grupos musculares). */
export function getAllRoutines(filters: RoutineFilters = {}, db: AppDatabase = appDb): RoutineSummary[] {
  const conditions: SQL[] = [];
  const search = filters.search?.trim();
  if (search) {
    conditions.push(sql`lower(${routines.name}) LIKE ${`%${escapeLike(search.toLowerCase())}%`} ESCAPE '\\'`);
  }
  // Ambos a la vez = sin filtro de origen.
  if (filters.onlyCoach && !filters.onlyMine) conditions.push(eq(routines.isFromCoach, true));
  if (filters.onlyMine && !filters.onlyCoach) conditions.push(eq(routines.isFromCoach, false));

  const rows = db
    .select({
      id: routines.id,
      name: routines.name,
      description: routines.description,
      isFromCoach: routines.isFromCoach,
      createdAt: routines.createdAt,
      updatedAt: routines.updatedAt,
      exerciseCount: count(routineExercises.id),
    })
    .from(routines)
    .leftJoin(routineExercises, eq(routineExercises.routineId, routines.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .groupBy(routines.id)
    .orderBy(sql`lower(${routines.name})`, asc(routines.id))
    .all();
  if (rows.length === 0) return [];

  const groupRows = db
    .select({ routineId: routineExercises.routineId, muscleGroup: exercises.muscleGroup })
    .from(routineExercises)
    .innerJoin(exercises, eq(exercises.id, routineExercises.exerciseId))
    .where(
      inArray(
        routineExercises.routineId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(routineExercises.routineId), asc(routineExercises.orderIndex))
    .all();
  const byRoutine = new Map<string, RoutineSummary['muscleGroups']>();
  for (const g of groupRows) {
    const list = byRoutine.get(g.routineId);
    if (list) list.push(g.muscleGroup);
    else byRoutine.set(g.routineId, [g.muscleGroup]);
  }

  return rows.map((r) => ({ ...r, muscleGroups: topMuscleGroups(byRoutine.get(r.id) ?? []) }));
}

function readDetail(id: string, db: Executor): RoutineDetail | undefined {
  const routine = db.select().from(routines).where(eq(routines.id, id)).get();
  if (!routine) return undefined;
  const rows = db
    .select({ re: routineExercises, exercise: exercises })
    .from(routineExercises)
    .innerJoin(exercises, eq(exercises.id, routineExercises.exerciseId))
    .where(eq(routineExercises.routineId, id))
    .orderBy(asc(routineExercises.orderIndex), asc(routineExercises.id))
    .all();
  return {
    ...routine,
    exercises: rows.map(({ re, exercise }) => ({
      id: re.id,
      orderIndex: re.orderIndex,
      targetSets: re.targetSets,
      targetReps: re.targetReps,
      restSeconds: re.restSeconds,
      notes: re.notes,
      exercise,
    })),
  };
}

export function getRoutineById(id: string, db: AppDatabase = appDb): RoutineDetail | undefined {
  return readDetail(id, db);
}

function assertExercisesExist(tx: Executor, data: NormalizedRoutineInput): void {
  const ids = data.exercises.map((e) => e.exerciseId);
  const found = new Set(
    tx
      .select({ id: exercises.id })
      .from(exercises)
      .where(inArray(exercises.id, ids))
      .all()
      .map((r) => r.id),
  );
  const missing = ids.findIndex((x) => !found.has(x));
  if (missing >= 0) {
    throw new RoutineValidationError('El ejercicio ya no existe en la biblioteca.', 'exerciseId', missing);
  }
}

function insertExercises(tx: Executor, routineId: string, data: NormalizedRoutineInput): void {
  if (data.exercises.length === 0) return;
  tx.insert(routineExercises)
    .values(data.exercises.map((e) => ({ routineId, ...e })))
    .run();
}

export function createRoutine(input: RoutineInput, db: AppDatabase = appDb): RoutineDetail {
  const data = validateRoutineInput(input);
  return db.transaction((tx) => {
    assertExercisesExist(tx, data);
    const routine = tx
      .insert(routines)
      .values({ name: data.name, description: data.description, isFromCoach: data.isFromCoach })
      .returning({ id: routines.id })
      .get();
    insertExercises(tx, routine.id, data);
    return readDetail(routine.id, tx) as RoutineDetail;
  });
}

export function updateRoutine(id: string, input: RoutineInput, db: AppDatabase = appDb): RoutineDetail | undefined {
  const data = validateRoutineInput(input);
  return db.transaction((tx) => {
    const exists = tx.select({ id: routines.id }).from(routines).where(eq(routines.id, id)).get();
    if (!exists) return undefined;
    assertExercisesExist(tx, data);
    tx.update(routines)
      .set({
        name: data.name,
        description: data.description,
        isFromCoach: data.isFromCoach,
        updatedAt: new Date(),
      })
      .where(eq(routines.id, id))
      .run();
    tx.delete(routineExercises).where(eq(routineExercises.routineId, id)).run();
    insertExercises(tx, id, data);
    return readDetail(id, tx);
  });
}

export function duplicateRoutine(id: string, newName?: string, db: AppDatabase = appDb): RoutineDetail | undefined {
  return db.transaction((tx) => {
    const source = readDetail(id, tx);
    if (!source) return undefined;
    const name = newName?.trim() || copyRoutineName(source.name);
    const copy = tx
      .insert(routines)
      .values({ name, description: source.description, isFromCoach: false })
      .returning({ id: routines.id })
      .get();
    if (source.exercises.length > 0) {
      tx.insert(routineExercises)
        .values(
          source.exercises.map((e, i) => ({
            routineId: copy.id,
            exerciseId: e.exercise.id,
            orderIndex: i,
            targetSets: e.targetSets,
            targetReps: e.targetReps,
            restSeconds: e.restSeconds,
            notes: e.notes,
          })),
        )
        .run();
    }
    return readDetail(copy.id, tx);
  });
}

/** @returns true si se borró, false si no existía. */
export function deleteRoutine(id: string, db: AppDatabase = appDb): boolean {
  return db.delete(routines).where(eq(routines.id, id)).returning({ id: routines.id }).all().length > 0;
}

export function countRoutinesUsingExercise(exerciseId: string, db: AppDatabase = appDb): number {
  const row = db
    .select({ n: countDistinct(routineExercises.routineId) })
    .from(routineExercises)
    .where(eq(routineExercises.exerciseId, exerciseId))
    .get();
  return row?.n ?? 0;
}
