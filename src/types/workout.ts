/**
 * Contratos del Workout Player (Fase 2).
 *
 * - Tipos `Active*`: sesión en curso, solo en memoria (Zustand) y persistida en el
 *   kv-store de expo-sqlite para sobrevivir a un cierre de la app. Fechas en epoch ms.
 * - Tipos de repositorio (`Save*`, `WorkoutHistoryItem`, `WorkoutSessionDetail`,
 *   `LastPerformance`): entrada/salida de `src/db/repositories/workoutRepository.ts`.
 *   Fechas como `Date` (igual que los tipos inferidos del esquema), salvo
 *   `LastPerformance.performedAt` (epoch ms, porque se persiste en JSON).
 *
 * Ver docs/ARCHITECTURE.md, sección "Workout Player".
 */
import type { StateStorage } from 'zustand/middleware';

import type { AppDatabase } from '@/db/client';
import type { Exercise, MuscleGroup, WorkoutSession, WorkoutSet } from '@/db/schema';
import type { RoutineDetail } from '@/types/routine';

// ---------------------------------------------------------------------------
// Sesión activa (en memoria)
// ---------------------------------------------------------------------------

/** Descanso por defecto (segundos) al completar una serie. */
export const DEFAULT_REST_SECONDS = 90;

/** Nombre por defecto de una sesión libre (sin rutina). */
export const DEFAULT_SESSION_NAME = 'Entrenamiento libre';

/** Serie en curso. `null` = campo aún sin rellenar en la UI. */
export interface ActiveSet {
  /** Id de cliente (UUID) para `key` de React; no se guarda en la BD. */
  id: string;
  weightKg: number | null;
  reps: number | null;
  rpe: number | null;
  completed: boolean;
}

/** Objetivo de la rutina para un ejercicio (copia de `routine_exercises`). */
export interface ActiveExerciseTarget {
  sets: number;
  /** Normalizado: "12" o "8-10". */
  reps: string;
  /** Descanso tras completar una serie de este ejercicio. 0 = no arrancar descanso. */
  restSeconds: number;
  notes: string | null;
}

/** Ejercicio dentro de la sesión activa: copia de los campos necesarios del ejercicio. */
export interface ActiveExercise {
  exerciseId: string;
  name: string;
  muscleGroup: MuscleGroup;
  coachNotes: string | null;
  sets: ActiveSet[];
  /**
   * Solo en ejercicios cargados con `startSessionFromRoutine`. Ausente (`undefined`, p. ej.
   * sesiones persistidas en Fase 2) o `null` = sin objetivo (ejercicio añadido a mano).
   */
  target?: ActiveExerciseTarget | null;
}

export interface ActiveSession {
  /** UUID de cliente; se usa como PK de `workout_sessions` al guardar (guardado idempotente). */
  id: string;
  name: string;
  routineId: string | null;
  /** Epoch ms. El cronómetro se deriva: `computeElapsedSeconds(startedAt, Date.now())`. */
  startedAt: number;
  /** Orden en que se añadieron = orden en que se guardan (`exercise_order`). */
  exercises: ActiveExercise[];
}

/** Parche aplicable a una serie desde la UI. */
export type ActiveSetPatch = Partial<Pick<ActiveSet, 'weightKg' | 'reps' | 'rpe'>>;

// ---------------------------------------------------------------------------
// Repositorio (src/db/repositories/workoutRepository.ts)
// ---------------------------------------------------------------------------

/** Una serie COMPLETADA lista para insertar. */
export interface SaveWorkoutSetInput {
  exerciseId: string;
  /** 0..n: posición del ejercicio en la sesión. */
  exerciseOrder: number;
  /** 1..n por ejercicio (renumerado: solo series completadas, sin huecos). */
  setNumber: number;
  /** 0 para peso corporal. */
  weightKg: number;
  /** >= 1. */
  reps: number;
  rpe: number | null;
}

export interface SaveWorkoutSessionInput {
  /** Si se da, se usa como PK. Si ya existe una sesión con ese id no se inserta nada (idempotente). */
  id?: string;
  routineId: string | null;
  name: string;
  startedAt: Date;
  endedAt: Date;
  notes: string | null;
  /** Debe contener al menos una serie. Todas se guardan con `completed = true`. */
  sets: SaveWorkoutSetInput[];
}

/** Fila del historial (solo sesiones terminadas, `ended_at IS NOT NULL`). */
export interface WorkoutHistoryItem {
  id: string;
  name: string;
  startedAt: Date;
  endedAt: Date;
  durationSeconds: number;
  notes: string | null;
  /** Ejercicios distintos con al menos una serie completada. */
  exerciseCount: number;
  /** Series completadas. */
  setCount: number;
  /** Σ weightKg × reps de las series completadas. */
  totalVolumeKg: number;
}

export interface WorkoutSessionDetailExercise {
  exercise: Pick<Exercise, 'id' | 'name' | 'muscleGroup'>;
  /** Ordenadas por `setNumber`. */
  sets: WorkoutSet[];
}

export interface WorkoutSessionDetail {
  session: WorkoutSession;
  /** Ordenados por `exerciseOrder`. */
  exercises: WorkoutSessionDetailExercise[];
  totalVolumeKg: number;
}

export interface LastPerformanceSet {
  setNumber: number;
  weightKg: number;
  reps: number;
  rpe: number | null;
}

/** Series completadas de un ejercicio en la sesión terminada más reciente que lo incluye. */
export interface LastPerformance {
  exerciseId: string;
  sessionId: string;
  /**
   * `ended_at` de esa sesión en epoch ms (no `Date`: este objeto se persiste en JSON
   * dentro del store y un `Date` volvería como string al rehidratar).
   */
  performedAt: number;
  /** Ordenadas por `setNumber`. */
  sets: LastPerformanceSet[];
}

export interface WorkoutHistoryQuery {
  limit?: number;
  offset?: number;
}

/**
 * Firmas que debe implementar `src/db/repositories/workoutRepository.ts`
 * (cada función recibe `db: AppDatabase = appDb` como último parámetro).
 */
export interface WorkoutRepositoryContract {
  /** Inserta sesión + series en UNA transacción. Lanza `WorkoutValidationError` si `sets` está vacío. */
  saveWorkoutSession(input: SaveWorkoutSessionInput): WorkoutSession;
  /** Más reciente primero (`started_at DESC`). */
  getWorkoutHistory(query?: WorkoutHistoryQuery): WorkoutHistoryItem[];
  getWorkoutSessionDetail(sessionId: string): WorkoutSessionDetail | undefined;
  getLastPerformanceByExercise(exerciseId: string): LastPerformance | null;
  /** Borra la sesión (sus series caen por CASCADE). */
  deleteWorkoutSession(sessionId: string): boolean;
}

// ---------------------------------------------------------------------------
// Store (src/store/useWorkoutStore.ts)
// ---------------------------------------------------------------------------

/** Clave del estado persistido en el kv-store. */
export const WORKOUT_STORE_PERSIST_KEY = 'repvault-active-workout';
/**
 * Subir y añadir `migrate` en `persist` si cambia la forma de `PersistedWorkoutState` de forma
 * incompatible. Fase 3 NO sube la versión: `ActiveExercise.target` es opcional y un estado v1
 * sin ese campo sigue siendo válido tal cual.
 */
export const WORKOUT_STORE_PERSIST_VERSION = 1;

/** Opciones de `createWorkoutStore(options?)`. Todas opcionales; los tests las inyectan. */
export interface WorkoutStoreOptions {
  /** BD; por defecto la de la app (resuelta de forma perezosa, como en `createExerciseStore`). */
  db?: AppDatabase;
  /** Almacenamiento de `persist`; por defecto `sqliteKvStorage`. Tests: `createMemoryStorage()`. */
  storage?: StateStorage;
  /** Reloj (epoch ms); por defecto `Date.now`. */
  now?: () => number;
}

/** Subconjunto del estado que se persiste en el kv-store (ver `partialize`). */
export interface PersistedWorkoutState {
  activeSession: ActiveSession | null;
  previousPerformance: Record<string, LastPerformance | null>;
  restDurationSeconds: number;
  restTimerSeconds: number;
  restEndsAt: number | null;
  isRestTimerRunning: boolean;
}

export interface WorkoutStoreState extends PersistedWorkoutState {
  // --- Estado no persistido ---
  isSaving: boolean;
  error: string | null;

  // --- Sesión ---
  /** Crea la sesión si no hay una activa. Devuelve el id de la sesión activa (nueva o existente). */
  startSession: (name?: string, routineId?: string | null) => string;
  /**
   * Si ya hay una sesión activa NO hace nada y devuelve su id (la UI debe comprobar antes
   * `activeSession` y pedir terminar/descartar: "Ya hay un entrenamiento en curso").
   * Si no, crea la sesión con `name = routine.name` y `routineId = routine.id`, y carga los
   * ejercicios en `orderIndex` (sin duplicados por `exerciseId`) con `target` y
   * `targetSets` series vacías (peso/reps `null`); carga `previousPerformance` de cada uno.
   */
  startSessionFromRoutine: (routine: RoutineDetail) => string;
  /** Añade el ejercicio con una serie vacía y carga su `previousPerformance`. No-op si ya está. */
  addExerciseToSession: (exercise: Exercise) => void;
  removeExerciseFromSession: (exerciseId: string) => void;
  /** Añade una serie copiando peso/reps de la última serie de ese ejercicio en la sesión (si existe). */
  addSet: (exerciseId: string) => void;
  updateSet: (exerciseId: string, setIndex: number, patch: ActiveSetPatch) => void;
  /**
   * Alterna `completed`. Al marcar como completada: exige `reps >= 1` (si no, no cambia y
   * devuelve false), normaliza `weightKg: null -> 0` y arranca el descanso con
   * `target.restSeconds` del ejercicio si existe (0 = no arranca descanso) o, si no,
   * `restDurationSeconds`. Devuelve el nuevo valor de `completed`.
   */
  toggleSetCompleted: (exerciseId: string, setIndex: number) => boolean;
  removeSet: (exerciseId: string, setIndex: number) => void;
  /**
   * Guarda en una transacción solo las series completadas y limpia la sesión y el descanso.
   * Devuelve el id guardado, o `undefined` (y `error`) si no hay series completadas o falla la BD;
   * en ese caso la sesión activa se conserva.
   */
  finishSession: (notes?: string) => string | undefined;
  /** Descarta la sesión activa sin guardar nada y detiene el descanso. */
  discardSession: () => void;

  // --- Descanso ---
  /** Arranca (o reinicia) el descanso: `restEndsAt = now + seconds*1000`, `restTimerSeconds = seconds`. */
  startRestTimer: (seconds?: number) => void;
  /** Suma (o resta, si es negativo) segundos al descanso en curso. Si el resultado es <= 0, lo detiene. */
  addRestTime: (deltaSeconds: number) => void;
  stopRestTimer: () => void;
  /** Cambia la duración por defecto (preferencia; persiste). */
  setRestDuration: (seconds: number) => void;

  clearError: () => void;
}

/** Totales para la pantalla de Perfil. */
export interface GlobalStats {
  /** Sesiones terminadas (`ended_at IS NOT NULL`). */
  totalWorkouts: number;
  /** Σ weightKg × reps de las series completadas de sesiones terminadas. */
  totalVolumeKg: number;
  /** Ejercicios de la biblioteca (filas de `exercises`). */
  totalExercises: number;
}
