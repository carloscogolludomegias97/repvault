/**
 * Lógica pura del Workout Player compartida por store y repositorio.
 */
import type { ActiveSession, SaveWorkoutSessionInput, SaveWorkoutSetInput } from '@/types/workout';

/** Volumen de una serie (kg). */
export function setVolumeKg(weightKg: number | null, reps: number | null): number {
  return (weightKg ?? 0) * (reps ?? 0);
}

/**
 * Convierte la sesión activa en la entrada del repositorio:
 * - solo series completadas con `reps >= 1` (peso `null` -> 0);
 * - `setNumber` renumerado 1..n por ejercicio;
 * - `exerciseOrder` 0..n contando solo ejercicios con alguna serie guardada.
 * `sets` puede quedar vacío: el llamador decide (el repositorio lo rechaza).
 */
export function toSaveWorkoutSessionInput(
  session: ActiveSession,
  endedAt: number,
  notes?: string | null,
): SaveWorkoutSessionInput {
  const sets: SaveWorkoutSetInput[] = [];
  let exerciseOrder = 0;
  for (const exercise of session.exercises) {
    const done = exercise.sets.filter((s) => s.completed && (s.reps ?? 0) >= 1);
    if (done.length === 0) continue;
    done.forEach((s, i) => {
      sets.push({
        exerciseId: exercise.exerciseId,
        exerciseOrder,
        setNumber: i + 1,
        weightKg: s.weightKg ?? 0,
        reps: s.reps ?? 0,
        rpe: s.rpe,
      });
    });
    exerciseOrder += 1;
  }
  const trimmedNotes = notes?.trim();
  return {
    id: session.id,
    routineId: session.routineId,
    name: session.name,
    startedAt: new Date(session.startedAt),
    endedAt: new Date(Math.max(endedAt, session.startedAt)),
    notes: trimmedNotes ? trimmedNotes : null,
    sets,
  };
}
