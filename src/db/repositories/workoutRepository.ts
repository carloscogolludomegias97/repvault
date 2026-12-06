import { and, asc, desc, eq, isNotNull, sql } from 'drizzle-orm';

import { db as appDb, type AppDatabase } from '@/db/client';
import {
  exercises,
  routines,
  workoutSessions,
  workoutSets,
  type WorkoutSession,
  type WorkoutSet,
} from '@/db/schema';
import type { GlobalStats } from '@/types/health';
import type {
  LastPerformance,
  SaveWorkoutSessionInput,
  WorkoutHistoryItem,
  WorkoutHistoryQuery,
  WorkoutSessionDetail,
  WorkoutSessionDetailExercise,
} from '@/types/workout';

/** Datos de entrada inválidos (p. ej. sesión sin series). */
export class WorkoutValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkoutValidationError';
  }
}

/**
 * Inserta sesión + series en una transacción. Idempotente por `input.id`:
 * si ya existe una sesión con ese id se devuelve la existente sin insertar nada.
 */
export function saveWorkoutSession(input: SaveWorkoutSessionInput, db: AppDatabase = appDb): WorkoutSession {
  if (input.sets.length === 0) {
    throw new WorkoutValidationError('No hay series completadas que guardar.');
  }
  for (const s of input.sets) {
    if (!Number.isFinite(s.reps) || s.reps < 1) {
      throw new WorkoutValidationError('Todas las series deben tener al menos 1 repetición.');
    }
    if (!Number.isFinite(s.weightKg) || s.weightKg < 0) {
      throw new WorkoutValidationError('El peso no puede ser negativo.');
    }
  }

  return db.transaction((tx) => {
    if (input.id) {
      const existing = tx.select().from(workoutSessions).where(eq(workoutSessions.id, input.id)).get();
      if (existing) return existing;
    }
    // La rutina de origen pudo borrarse durante la sesión: se guarda sin vínculo (como haría
    // ON DELETE SET NULL) en lugar de fallar por FK y bloquear el guardado del entrenamiento.
    const routineId =
      input.routineId &&
      tx.select({ id: routines.id }).from(routines).where(eq(routines.id, input.routineId)).get()
        ? input.routineId
        : null;
    const durationSeconds = Math.max(
      0,
      Math.round((input.endedAt.getTime() - input.startedAt.getTime()) / 1000),
    );
    const session = tx
      .insert(workoutSessions)
      .values({
        ...(input.id ? { id: input.id } : {}),
        routineId,
        name: input.name,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        durationSeconds,
        notes: input.notes,
      })
      .returning()
      .get();
    tx.insert(workoutSets)
      .values(
        input.sets.map((s) => ({
          sessionId: session.id,
          exerciseId: s.exerciseId,
          exerciseOrder: s.exerciseOrder,
          setNumber: s.setNumber,
          weightKg: s.weightKg,
          reps: s.reps,
          rpe: s.rpe,
          completed: true,
        })),
      )
      .run();
    return session;
  });
}

/** Sesiones terminadas, más recientes primero. Uso típico: `getWorkoutHistory({ limit: 20 })`. */
export function getWorkoutHistory(
  query: WorkoutHistoryQuery = {},
  db: AppDatabase = appDb,
): WorkoutHistoryItem[] {
  const base = db
    .select({
      id: workoutSessions.id,
      name: workoutSessions.name,
      startedAt: workoutSessions.startedAt,
      endedAt: workoutSessions.endedAt,
      durationSeconds: workoutSessions.durationSeconds,
      notes: workoutSessions.notes,
      exerciseCount: sql<number>`count(DISTINCT ${workoutSets.exerciseId})`,
      setCount: sql<number>`count(${workoutSets.id})`,
      totalVolumeKg: sql<number>`coalesce(sum(${workoutSets.weightKg} * ${workoutSets.reps}), 0)`,
    })
    .from(workoutSessions)
    .leftJoin(
      workoutSets,
      and(eq(workoutSets.sessionId, workoutSessions.id), eq(workoutSets.completed, true)),
    )
    .where(isNotNull(workoutSessions.endedAt))
    .groupBy(workoutSessions.id)
    .orderBy(desc(workoutSessions.startedAt), asc(workoutSessions.id));

  // SQLite exige LIMIT para usar OFFSET: sin límite explícito se usa un límite máximo.
  // (drizzle omite `LIMIT -1`, así que no sirve como "sin límite".)
  const limit = query.limit ?? (query.offset ? Number.MAX_SAFE_INTEGER : undefined);
  const limited = limit !== undefined ? base.limit(limit) : base;
  const rows = (query.offset ? limited.offset(query.offset) : limited).all();

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    startedAt: r.startedAt,
    endedAt: r.endedAt ?? r.startedAt,
    durationSeconds: r.durationSeconds ?? 0,
    notes: r.notes,
    exerciseCount: Number(r.exerciseCount),
    setCount: Number(r.setCount),
    totalVolumeKg: Number(r.totalVolumeKg),
  }));
}

export function getWorkoutSessionDetail(
  sessionId: string,
  db: AppDatabase = appDb,
): WorkoutSessionDetail | undefined {
  const session = db.select().from(workoutSessions).where(eq(workoutSessions.id, sessionId)).get();
  if (!session) return undefined;

  const rows = db
    .select({
      set: workoutSets,
      exerciseName: exercises.name,
      exerciseMuscleGroup: exercises.muscleGroup,
    })
    .from(workoutSets)
    .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
    .where(eq(workoutSets.sessionId, sessionId))
    .orderBy(asc(workoutSets.exerciseOrder), asc(workoutSets.setNumber))
    .all();

  const groups: WorkoutSessionDetailExercise[] = [];
  let current: WorkoutSessionDetailExercise | undefined;
  let currentOrder: number | undefined;
  let totalVolumeKg = 0;
  for (const row of rows) {
    const set: WorkoutSet = row.set;
    if (!current || currentOrder !== set.exerciseOrder || current.exercise.id !== set.exerciseId) {
      current = {
        exercise: { id: set.exerciseId, name: row.exerciseName, muscleGroup: row.exerciseMuscleGroup },
        sets: [],
      };
      currentOrder = set.exerciseOrder;
      groups.push(current);
    }
    current.sets.push(set);
    if (set.completed) totalVolumeKg += set.weightKg * set.reps;
  }
  return { session, exercises: groups, totalVolumeKg };
}

/** Series completadas de `exerciseId` en la sesión terminada más reciente que lo incluye. */
export function getLastPerformanceByExercise(
  exerciseId: string,
  db: AppDatabase = appDb,
): LastPerformance | null {
  const last = db
    .select({ sessionId: workoutSessions.id, endedAt: workoutSessions.endedAt })
    .from(workoutSets)
    .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
    .where(
      and(
        eq(workoutSets.exerciseId, exerciseId),
        eq(workoutSets.completed, true),
        isNotNull(workoutSessions.endedAt),
      ),
    )
    .orderBy(desc(workoutSessions.endedAt))
    .limit(1)
    .get();
  if (!last || !last.endedAt) return null;

  const sets = db
    .select({
      setNumber: workoutSets.setNumber,
      weightKg: workoutSets.weightKg,
      reps: workoutSets.reps,
      rpe: workoutSets.rpe,
    })
    .from(workoutSets)
    .where(
      and(
        eq(workoutSets.sessionId, last.sessionId),
        eq(workoutSets.exerciseId, exerciseId),
        eq(workoutSets.completed, true),
      ),
    )
    .orderBy(asc(workoutSets.setNumber))
    .all();

  return { exerciseId, sessionId: last.sessionId, performedAt: last.endedAt.getTime(), sets };
}

/** @returns true si se borró. Las series caen por CASCADE. */
export function deleteWorkoutSession(sessionId: string, db: AppDatabase = appDb): boolean {
  return (
    db
      .delete(workoutSessions)
      .where(eq(workoutSessions.id, sessionId))
      .returning({ id: workoutSessions.id })
      .all().length > 0
  );
}

// ---------------------------------------------------------------------------
// Salud (Fase 4): ver HealthRepositoryContract en src/types/health.ts
// ---------------------------------------------------------------------------

/** Fila de la sesión sin series, o `undefined`. */
export function getWorkoutSessionById(sessionId: string, db: AppDatabase = appDb): WorkoutSession | undefined {
  return db.select().from(workoutSessions).where(eq(workoutSessions.id, sessionId)).get();
}

/** Marca `synced_to_health = 1`. `true` si la sesión existe. */
export function markSessionSynced(sessionId: string, db: AppDatabase = appDb): boolean {
  return (
    db
      .update(workoutSessions)
      .set({ syncedToHealth: true })
      .where(eq(workoutSessions.id, sessionId))
      .returning({ id: workoutSessions.id })
      .all().length > 0
  );
}

/** Sesiones terminadas pendientes de exportar, la más antigua primero. */
export function getUnsyncedSessions(db: AppDatabase = appDb): WorkoutSession[] {
  return db
    .select()
    .from(workoutSessions)
    .where(and(isNotNull(workoutSessions.endedAt), eq(workoutSessions.syncedToHealth, false)))
    .orderBy(asc(workoutSessions.endedAt), asc(workoutSessions.id))
    .all();
}

/** Totales para la pantalla de Perfil. */
export function getGlobalStats(db: AppDatabase = appDb): GlobalStats {
  const workouts = db
    .select({ n: sql<number>`count(*)` })
    .from(workoutSessions)
    .where(isNotNull(workoutSessions.endedAt))
    .get();
  const volume = db
    .select({ v: sql<number>`coalesce(sum(${workoutSets.weightKg} * ${workoutSets.reps}), 0)` })
    .from(workoutSets)
    .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
    .where(and(eq(workoutSets.completed, true), isNotNull(workoutSessions.endedAt)))
    .get();
  const library = db.select({ n: sql<number>`count(*)` }).from(exercises).get();
  return {
    totalWorkouts: Number(workouts?.n ?? 0),
    totalVolumeKg: Number(volume?.v ?? 0),
    totalExercises: Number(library?.n ?? 0),
  };
}
