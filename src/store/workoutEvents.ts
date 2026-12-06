/**
 * Bus mínimo de eventos de entrenamiento. Desacopla `useWorkoutStore` (emite) de
 * `useHealthStore` (escucha) sin importación circular: ninguno de los dos importa al otro.
 *
 * - `emitWorkoutSaved` es síncrono y NUNCA lanza: cada listener se ejecuta en su propio try/catch.
 * - Los listeners deben ser rápidos y no bloquear: el trabajo asíncrono se lanza con `void promise`.
 */
export type WorkoutSavedListener = (sessionId: string) => void;

const listeners = new Set<WorkoutSavedListener>();

/** Suscribe un listener. Devuelve la función para desuscribirlo. */
export function onWorkoutSaved(listener: WorkoutSavedListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Notifica que la sesión `sessionId` quedó guardada en SQLite. */
export function emitWorkoutSaved(sessionId: string): void {
  for (const listener of [...listeners]) {
    try {
      listener(sessionId);
    } catch (e) {
      console.warn('Listener de workout guardado falló:', e);
    }
  }
}

/** Solo tests: elimina todos los listeners. */
export function clearWorkoutSavedListenersForTesting(): void {
  listeners.clear();
}
