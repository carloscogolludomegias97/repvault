/**
 * Lógica pura de Rutinas, compartida por repositorio, store y UI.
 */
import type { MuscleGroup } from '@/db/schema';
import {
  ROUTINE_COPY_SUFFIX,
  ROUTINE_LIMITS,
  RoutineValidationError,
  type NormalizedRoutineInput,
  type RoutineInput,
} from '@/types/routine';

const TARGET_REPS_PATTERN = /^(\d{1,3})(?:\s*-\s*(\d{1,3}))?$/;

export interface TargetRepsRange {
  min: number;
  max: number;
}

/**
 * Interpreta "12" o "8-10" (espacios opcionales alrededor del guion).
 * @returns `null` si el formato es inválido, algún extremo es < 1 o `min > max`.
 */
export function parseTargetReps(raw: string): TargetRepsRange | null {
  const match = TARGET_REPS_PATTERN.exec(raw.trim());
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] === undefined ? min : Number(match[2]);
  if (min < ROUTINE_LIMITS.minReps || min > max) return null;
  return { min, max };
}

/**
 * Forma canónica guardada en `routine_exercises.target_reps`:
 * "8 - 10" -> "8-10", "08" -> "8", "10-10" -> "10". `null` si es inválido.
 */
export function normalizeTargetReps(raw: string): string | null {
  const range = parseTargetReps(raw);
  if (!range) return null;
  return range.min === range.max ? String(range.min) : `${range.min}-${range.max}`;
}

/**
 * Grupos musculares principales de una rutina, dados los grupos de sus ejercicios en orden:
 * por frecuencia descendente y, a igualdad, por primera aparición. Como máximo `max`.
 */
export function topMuscleGroups(
  groupsInOrder: readonly MuscleGroup[],
  max: number = ROUTINE_LIMITS.maxSummaryMuscleGroups,
): MuscleGroup[] {
  const stats = new Map<MuscleGroup, { count: number; first: number }>();
  groupsInOrder.forEach((g, i) => {
    const s = stats.get(g);
    if (s) s.count += 1;
    else stats.set(g, { count: 1, first: i });
  });
  return [...stats.entries()]
    .sort(([, a], [, b]) => b.count - a.count || a.first - b.first)
    .slice(0, Math.max(0, max))
    .map(([g]) => g);
}

/** Nombre por defecto al duplicar una rutina. */
export function copyRoutineName(name: string): string {
  return `${name.trim()}${ROUTINE_COPY_SUFFIX}`;
}

function trimToNull(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function isIntInRange(n: number, min: number, max: number): boolean {
  return Number.isInteger(n) && n >= min && n <= max;
}

/**
 * Valida y normaliza la entrada del constructor de rutinas. Reglas:
 * - `name` obligatorio (recortado).
 * - Al menos un ejercicio y sin `exerciseId` repetidos (el Workout Player no admite duplicados).
 * - `targetSets` entero 1..20; `targetReps` "N" o "N-M" (1..999, N <= M), normalizado;
 *   `restSeconds` entero 0..600.
 * - `description`/`notes` recortados (vacío -> `null`); `isFromCoach` por defecto `false`.
 * - `orderIndex` = posición en el array.
 * @throws RoutineValidationError con el primer error encontrado.
 */
export function validateRoutineInput(input: RoutineInput): NormalizedRoutineInput {
  const name = input.name.trim();
  if (!name) throw new RoutineValidationError('El nombre es obligatorio.', 'name');
  if (input.exercises.length === 0) {
    throw new RoutineValidationError('Añade al menos un ejercicio a la rutina.', 'exercises');
  }

  const seen = new Set<string>();
  const exercises = input.exercises.map((e, i) => {
    if (!e.exerciseId) {
      throw new RoutineValidationError('Ejercicio no válido.', 'exerciseId', i);
    }
    if (seen.has(e.exerciseId)) {
      throw new RoutineValidationError('El ejercicio ya está en la rutina.', 'exerciseId', i);
    }
    seen.add(e.exerciseId);
    if (!isIntInRange(e.targetSets, ROUTINE_LIMITS.minSets, ROUTINE_LIMITS.maxSets)) {
      throw new RoutineValidationError(
        `Las series deben estar entre ${ROUTINE_LIMITS.minSets} y ${ROUTINE_LIMITS.maxSets}.`,
        'targetSets',
        i,
      );
    }
    const targetReps = normalizeTargetReps(e.targetReps);
    if (!targetReps) {
      throw new RoutineValidationError(
        'Repeticiones no válidas: usa un número ("12") o un rango ("8-10").',
        'targetReps',
        i,
      );
    }
    if (
      !isIntInRange(e.restSeconds, ROUTINE_LIMITS.minRestSeconds, ROUTINE_LIMITS.maxRestSeconds)
    ) {
      throw new RoutineValidationError(
        `El descanso debe estar entre ${ROUTINE_LIMITS.minRestSeconds} y ${ROUTINE_LIMITS.maxRestSeconds} segundos.`,
        'restSeconds',
        i,
      );
    }
    return {
      exerciseId: e.exerciseId,
      orderIndex: i,
      targetSets: e.targetSets,
      targetReps,
      restSeconds: e.restSeconds,
      notes: trimToNull(e.notes),
    };
  });

  return {
    name,
    description: trimToNull(input.description),
    isFromCoach: input.isFromCoach ?? false,
    exercises,
  };
}
