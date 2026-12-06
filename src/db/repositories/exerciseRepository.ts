import { and, asc, count, eq, sql, type SQL } from 'drizzle-orm';

import { db as appDb, type AppDatabase } from '@/db/client';
import { exercises, workoutSets, type Exercise, type MuscleGroup } from '@/db/schema';

export interface ExerciseFilters {
  search?: string;
  muscleGroup?: MuscleGroup | string;
  onlyCoach?: boolean;
}

export interface CreateExerciseInput {
  name: string;
  muscleGroup: MuscleGroup;
  equipment?: string | null;
  coachNotes?: string | null;
  videoUrl?: string | null;
  isFromCoach?: boolean;
}

export type UpdateExerciseInput = Partial<CreateExerciseInput>;

/** El ejercicio tiene series registradas y no puede borrarse. */
export class ExerciseInUseError extends Error {
  constructor(public readonly exerciseId: string) {
    super('El ejercicio tiene series registradas en entrenamientos y no se puede eliminar.');
    this.name = 'ExerciseInUseError';
  }
}

/** Nombre vacío o inválido. */
export class ExerciseValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExerciseValidationError';
  }
}

function normalizeOptional(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function requireName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new ExerciseValidationError('El nombre es obligatorio.');
  return trimmed;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function getAllExercises(filters: ExerciseFilters = {}, db: AppDatabase = appDb): Exercise[] {
  const conditions: SQL[] = [];
  const search = filters.search?.trim();
  if (search) {
    conditions.push(sql`lower(${exercises.name}) LIKE ${`%${escapeLike(search.toLowerCase())}%`} ESCAPE '\\'`);
  }
  if (filters.muscleGroup) {
    conditions.push(eq(exercises.muscleGroup, filters.muscleGroup as MuscleGroup));
  }
  if (filters.onlyCoach) {
    conditions.push(eq(exercises.isFromCoach, true));
  }
  return db
    .select()
    .from(exercises)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(sql`lower(${exercises.name})`, asc(exercises.id))
    .all();
}

export function getExerciseById(id: string, db: AppDatabase = appDb): Exercise | undefined {
  return db.select().from(exercises).where(eq(exercises.id, id)).get();
}

export function createExercise(data: CreateExerciseInput, db: AppDatabase = appDb): Exercise {
  return db
    .insert(exercises)
    .values({
      name: requireName(data.name),
      muscleGroup: data.muscleGroup,
      equipment: normalizeOptional(data.equipment),
      coachNotes: normalizeOptional(data.coachNotes),
      videoUrl: normalizeOptional(data.videoUrl),
      isFromCoach: data.isFromCoach ?? true,
    })
    .returning()
    .get();
}

export function updateExercise(
  id: string,
  data: UpdateExerciseInput,
  db: AppDatabase = appDb,
): Exercise | undefined {
  const patch: Partial<typeof exercises.$inferInsert> = { updatedAt: new Date() };
  if (data.name !== undefined) patch.name = requireName(data.name);
  if (data.muscleGroup !== undefined) patch.muscleGroup = data.muscleGroup;
  if (data.equipment !== undefined) patch.equipment = normalizeOptional(data.equipment);
  if (data.coachNotes !== undefined) patch.coachNotes = normalizeOptional(data.coachNotes);
  if (data.videoUrl !== undefined) patch.videoUrl = normalizeOptional(data.videoUrl);
  if (data.isFromCoach !== undefined) patch.isFromCoach = data.isFromCoach;

  return db.update(exercises).set(patch).where(eq(exercises.id, id)).returning().get();
}

/** @returns true si se borró, false si no existía. @throws ExerciseInUseError si tiene series. */
export function deleteExercise(id: string, db: AppDatabase = appDb): boolean {
  const used = db
    .select({ n: count() })
    .from(workoutSets)
    .where(eq(workoutSets.exerciseId, id))
    .get();
  if (used && used.n > 0) throw new ExerciseInUseError(id);
  return db.delete(exercises).where(eq(exercises.id, id)).returning({ id: exercises.id }).all().length > 0;
}
