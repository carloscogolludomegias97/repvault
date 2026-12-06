/**
 * Lógica pura de exportación a salud: estimación de calorías y construcción del payload.
 * Sin dependencias nativas (testeable en Node).
 */
import type { WorkoutSession } from '@/db/schema';
import type { HealthWorkoutPayload } from '@/services/health/types';

/** MET del entrenamiento de fuerza general (Compendium of Physical Activities, ~5.0). */
export const STRENGTH_TRAINING_MET = 5.0;

/** Peso por defecto si no se conoce el de la usuaria. */
export const DEFAULT_BODY_WEIGHT_KG = 70;

/**
 * kcal = MET × kg × horas, redondeado al entero.
 * Devuelve 0 si la duración no es > 0 (o no es finita). Un peso nulo, no finito o <= 0 usa 70 kg.
 */
export function estimateStrengthCaloriesKcal(durationSeconds: number, bodyWeightKg?: number | null): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  const kg =
    bodyWeightKg != null && Number.isFinite(bodyWeightKg) && bodyWeightKg > 0 ? bodyWeightKg : DEFAULT_BODY_WEIGHT_KG;
  return Math.round(STRENGTH_TRAINING_MET * kg * (durationSeconds / 3600));
}

/**
 * Construye el payload desde la fila de `workout_sessions`.
 * - `null` si la sesión no está terminada (`endedAt === null`): no se exporta.
 * - `durationSeconds`: el de la fila; si falta, `round((endedAt - startedAt) / 1000)`; nunca < 0.
 * - `endedAt` nunca es anterior a `startedAt` (HealthKit rechaza intervalos invertidos).
 * - `estimatedCaloriesKcal` solo se incluye si es > 0.
 */
export function buildHealthWorkoutPayload(
  session: WorkoutSession,
  bodyWeightKg?: number | null,
): HealthWorkoutPayload | null {
  if (!session.endedAt) return null;
  const startedAt = session.startedAt;
  const endedAt = session.endedAt.getTime() < startedAt.getTime() ? startedAt : session.endedAt;
  const durationSeconds = Math.max(
    0,
    session.durationSeconds ?? Math.round((endedAt.getTime() - startedAt.getTime()) / 1000),
  );
  const kcal = estimateStrengthCaloriesKcal(durationSeconds, bodyWeightKg);
  return {
    sessionId: session.id,
    name: session.name,
    startedAt,
    endedAt,
    durationSeconds,
    ...(kcal > 0 ? { estimatedCaloriesKcal: kcal } : {}),
  };
}
