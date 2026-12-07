/**
 * Esquema relacional de RepVault (Drizzle ORM sobre SQLite).
 *
 * Convenciones (ver docs/ARCHITECTURE.md, "Decisiones del modelo de datos"):
 * - PK `text` con UUID v4 generado en cliente (preparado para una futura sincronización).
 * - Fechas como `integer` en modo `timestamp` (segundos Unix) -> `Date` en TypeScript.
 * - Booleanos como `integer` en modo `boolean` (0/1) -> `boolean` en TypeScript.
 * - Columnas en snake_case en SQL, camelCase en TypeScript.
 */
import { relations, sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { randomUUID } from '../utils/uuid';

export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'legs',
  'shoulders',
  'arms',
  'core',
  'full_body',
  'cardio',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

// ---------------------------------------------------------------------------
// Columnas comunes
// ---------------------------------------------------------------------------

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => randomUUID());

const createdAt = () =>
  integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`);

const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`)
    .$onUpdateFn(() => new Date());

// ---------------------------------------------------------------------------
// Tablas
// ---------------------------------------------------------------------------

export const exercises = sqliteTable(
  'exercises',
  {
    id: id(),
    name: text('name').notNull(),
    muscleGroup: text('muscle_group', { enum: MUSCLE_GROUPS }).notNull(),
    equipment: text('equipment'),
    coachNotes: text('coach_notes'),
    videoUrl: text('video_url'),
    isFromCoach: integer('is_from_coach', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('exercises_muscle_group_idx').on(table.muscleGroup)],
);

export const routines = sqliteTable('routines', {
  id: id(),
  name: text('name').notNull(),
  description: text('description'),
  isFromCoach: integer('is_from_coach', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const routineExercises = sqliteTable(
  'routine_exercises',
  {
    id: id(),
    routineId: text('routine_id')
      .notNull()
      .references(() => routines.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    orderIndex: integer('order_index').notNull(),
    targetSets: integer('target_sets').notNull().default(3),
    // Texto libre normalizado: "12" o rango "8-10" (ver `normalizeTargetReps`, src/utils/routine.ts).
    targetReps: text('target_reps').notNull().default('10'),
    restSeconds: integer('rest_seconds').notNull().default(90),
    notes: text('notes'),
  },
  (table) => [
    index('routine_exercises_routine_order_idx').on(table.routineId, table.orderIndex),
    index('routine_exercises_exercise_idx').on(table.exerciseId),
  ],
);

export const workoutSessions = sqliteTable(
  'workout_sessions',
  {
    id: id(),
    routineId: text('routine_id').references(() => routines.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    startedAt: integer('started_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    endedAt: integer('ended_at', { mode: 'timestamp' }),
    durationSeconds: integer('duration_seconds'),
    notes: text('notes'),
    syncedToHealth: integer('synced_to_health', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    index('workout_sessions_started_at_idx').on(table.startedAt),
    // "Último rendimiento": recorre las sesiones terminadas de más reciente a más antigua.
    index('workout_sessions_ended_at_idx').on(table.endedAt),
    index('workout_sessions_routine_idx').on(table.routineId),
  ],
);

export const workoutSets = sqliteTable(
  'workout_sets',
  {
    id: id(),
    sessionId: text('session_id')
      .notNull()
      .references(() => workoutSessions.id, { onDelete: 'cascade' }),
    // RESTRICT: el historial de entrenamientos no debe perderse en silencio al
    // borrar un ejercicio de la biblioteca. La UI debe impedir (o avisar) el borrado
    // de ejercicios con series registradas.
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    // Posición (0..n) del ejercicio dentro de la sesión, en el orden en que se realizó.
    // El detalle ordena por (exercise_order, set_number).
    exerciseOrder: integer('exercise_order').notNull().default(0),
    // 1..n por ejercicio dentro de la sesión (renumerado al guardar).
    setNumber: integer('set_number').notNull(),
    weightKg: real('weight_kg').notNull().default(0),
    reps: integer('reps').notNull().default(0),
    rpe: real('rpe'),
    completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    index('workout_sets_session_idx').on(table.sessionId, table.exerciseOrder, table.setNumber),
    // Cubre "último rendimiento": exercise_id -> session_id sin tocar la tabla.
    index('workout_sets_exercise_session_idx').on(table.exerciseId, table.sessionId),
  ],
);

// ---------------------------------------------------------------------------
// Relaciones (API relacional `db.query.*`)
// ---------------------------------------------------------------------------

export const exercisesRelations = relations(exercises, ({ many }) => ({
  routineExercises: many(routineExercises),
  workoutSets: many(workoutSets),
}));

export const routinesRelations = relations(routines, ({ many }) => ({
  routineExercises: many(routineExercises),
  workoutSessions: many(workoutSessions),
}));

export const routineExercisesRelations = relations(routineExercises, ({ one }) => ({
  routine: one(routines, { fields: [routineExercises.routineId], references: [routines.id] }),
  exercise: one(exercises, { fields: [routineExercises.exerciseId], references: [exercises.id] }),
}));

export const workoutSessionsRelations = relations(workoutSessions, ({ one, many }) => ({
  routine: one(routines, { fields: [workoutSessions.routineId], references: [routines.id] }),
  sets: many(workoutSets),
}));

export const workoutSetsRelations = relations(workoutSets, ({ one }) => ({
  session: one(workoutSessions, { fields: [workoutSets.sessionId], references: [workoutSessions.id] }),
  exercise: one(exercises, { fields: [workoutSets.exerciseId], references: [exercises.id] }),
}));

// ---------------------------------------------------------------------------
// Tipos inferidos
// ---------------------------------------------------------------------------

export type Exercise = typeof exercises.$inferSelect;
export type NewExercise = typeof exercises.$inferInsert;
export type Routine = typeof routines.$inferSelect;
export type NewRoutine = typeof routines.$inferInsert;
export type RoutineExercise = typeof routineExercises.$inferSelect;
export type NewRoutineExercise = typeof routineExercises.$inferInsert;
export type WorkoutSession = typeof workoutSessions.$inferSelect;
export type NewWorkoutSession = typeof workoutSessions.$inferInsert;
export type WorkoutSet = typeof workoutSets.$inferSelect;
export type NewWorkoutSet = typeof workoutSets.$inferInsert;
