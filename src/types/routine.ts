/**
 * Contratos de Rutinas (Fase 3).
 *
 * - Tipos de lectura (`RoutineSummary`, `RoutineDetail`): salida de
 *   `src/db/repositories/routineRepository.ts`. Fechas como `Date` (igual que el esquema).
 * - Tipos de escritura (`RoutineInput`, `RoutineExerciseInput`): entrada del constructor de
 *   rutinas. El orden de los ejercicios es la posición en el array (`orderIndex` 0..n-1).
 * - Validación y normalización puras en `src/utils/routine.ts` (`validateRoutineInput`).
 *
 * Ver docs/ARCHITECTURE.md, sección "Rutinas".
 */
import type { Exercise, MuscleGroup } from '@/db/schema';

// ---------------------------------------------------------------------------
// Reglas de validación
// ---------------------------------------------------------------------------

export const ROUTINE_LIMITS = {
  /** Series objetivo por ejercicio (entero). */
  minSets: 1,
  maxSets: 20,
  /** Repeticiones objetivo: cada extremo del rango (entero). */
  minReps: 1,
  maxReps: 999,
  /** Descanso entre series en segundos (entero). 0 = sin descanso automático. */
  minRestSeconds: 0,
  maxRestSeconds: 600,
  /** Máximo de grupos musculares mostrados en `RoutineSummary.muscleGroups`. */
  maxSummaryMuscleGroups: 3,
} as const;

/** Valores por defecto al añadir un ejercicio en el constructor (coinciden con el esquema). */
export const DEFAULT_ROUTINE_EXERCISE = {
  targetSets: 3,
  targetReps: '10',
  restSeconds: 90,
} as const;

/** Sufijo del nombre por defecto al duplicar: "<nombre> (copia)". */
export const ROUTINE_COPY_SUFFIX = ' (copia)';

/** Campo que provocó el error de validación (para mostrarlo junto al input). */
export type RoutineValidationField =
  | 'name'
  | 'exercises'
  | 'exerciseId'
  | 'targetSets'
  | 'targetReps'
  | 'restSeconds';

/** Entrada de rutina inválida. `exerciseIndex` indica la fila del constructor, si aplica. */
export class RoutineValidationError extends Error {
  constructor(
    message: string,
    public readonly field: RoutineValidationField,
    public readonly exerciseIndex: number | null = null,
  ) {
    super(message);
    this.name = 'RoutineValidationError';
  }
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

export interface RoutineSummary {
  id: string;
  name: string;
  description: string | null;
  isFromCoach: boolean;
  exerciseCount: number;
  /**
   * Grupos principales: ordenados por frecuencia (desc) y, a igualdad, por primera aparición
   * en la rutina. Máximo `ROUTINE_LIMITS.maxSummaryMuscleGroups`. Ver `topMuscleGroups`.
   */
  muscleGroups: MuscleGroup[];
  createdAt: Date;
  updatedAt: Date;
}

export interface RoutineExerciseDetail {
  /** Id de la fila `routine_exercises`. */
  id: string;
  orderIndex: number;
  targetSets: number;
  /** Normalizado: "12" o "8-10". */
  targetReps: string;
  restSeconds: number;
  notes: string | null;
  exercise: Exercise;
}

export interface RoutineDetail {
  id: string;
  name: string;
  description: string | null;
  isFromCoach: boolean;
  createdAt: Date;
  updatedAt: Date;
  /** Ordenados por `orderIndex`. */
  exercises: RoutineExerciseDetail[];
}

// ---------------------------------------------------------------------------
// Escritura
// ---------------------------------------------------------------------------

export interface RoutineExerciseInput {
  exerciseId: string;
  targetSets: number;
  /** Texto del usuario; se normaliza con `normalizeTargetReps` ("8 - 10" -> "8-10"). */
  targetReps: string;
  restSeconds: number;
  notes?: string | null;
}

export interface RoutineInput {
  name: string;
  description?: string | null;
  /** Por defecto `false` al crear desde la app (las rutinas de la entrenadora vienen del seed). */
  isFromCoach?: boolean;
  /** Al menos uno, sin `exerciseId` repetidos. Orden = posición en el array. */
  exercises: RoutineExerciseInput[];
}

/** `RoutineInput` tras `validateRoutineInput`: textos recortados, opcionales resueltos. */
export interface NormalizedRoutineInput {
  name: string;
  description: string | null;
  isFromCoach: boolean;
  exercises: {
    exerciseId: string;
    orderIndex: number;
    targetSets: number;
    targetReps: string;
    restSeconds: number;
    notes: string | null;
  }[];
}

export interface RoutineFilters {
  /** Búsqueda por nombre, sin distinguir mayúsculas (incluye acentos en mayúscula; texto literal). */
  search?: string;
  /** Solo rutinas de la entrenadora (`is_from_coach = 1`). */
  onlyCoach?: boolean;
  /** Solo rutinas propias (`is_from_coach = 0`). Si `onlyCoach` y `onlyMine` van juntos, no se filtra por origen. */
  onlyMine?: boolean;
}

/**
 * Firmas que debe implementar `src/db/repositories/routineRepository.ts`
 * (cada función recibe `db: AppDatabase = appDb` como último parámetro; todas síncronas).
 */
export interface RoutineRepositoryContract {
  /**
   * Orden `lower(name) ASC, id ASC`. Como máximo 2 consultas (agregado + grupos musculares),
   * nunca una por rutina.
   */
  getAllRoutines(filters?: RoutineFilters): RoutineSummary[];
  getRoutineById(id: string): RoutineDetail | undefined;
  /**
   * Valida (`validateRoutineInput`) y en UNA transacción inserta la rutina y sus ejercicios.
   * @throws RoutineValidationError (también si algún `exerciseId` no existe: field `exerciseId`).
   */
  createRoutine(input: RoutineInput): RoutineDetail;
  /**
   * Valida y en UNA transacción actualiza la rutina (`updatedAt = now`), borra todas sus
   * `routine_exercises` e inserta las nuevas. `undefined` si la rutina no existe.
   * @throws RoutineValidationError
   */
  updateRoutine(id: string, input: RoutineInput): RoutineDetail | undefined;
  /**
   * Copia rutina + ejercicios en una transacción con `isFromCoach = false`.
   * Nombre: `newName` recortado o `"<name> (copia)"`. `undefined` si no existe.
   */
  duplicateRoutine(id: string, newName?: string): RoutineDetail | undefined;
  /**
   * Borra la rutina (sus `routine_exercises` caen por CASCADE; las sesiones del historial
   * conservan su nombre y quedan con `routine_id = NULL`). `false` si no existía.
   */
  deleteRoutine(id: string): boolean;
  /** Nº de rutinas distintas que incluyen el ejercicio (para avisar antes de borrarlo). */
  countRoutinesUsingExercise(exerciseId: string): number;
}

/** Rutina de ejemplo para `seedRoutinesIfEmpty`: los ejercicios se buscan por nombre exacto. */
export interface SeedRoutine {
  name: string;
  description: string | null;
  exercises: (Omit<RoutineExerciseInput, 'exerciseId'> & { exerciseName: string })[];
}
