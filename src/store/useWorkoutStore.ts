import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import * as repo from '@/db/repositories/workoutRepository';
import type { Exercise } from '@/db/schema';
import { emitWorkoutSaved } from '@/store/workoutEvents';
import { sqliteKvStorage } from '@/store/persistStorage';
import {
  DEFAULT_REST_SECONDS,
  DEFAULT_SESSION_NAME,
  WORKOUT_STORE_PERSIST_KEY,
  WORKOUT_STORE_PERSIST_VERSION,
  type ActiveExercise,
  type ActiveSession,
  type ActiveSet,
  type LastPerformance,
  type PersistedWorkoutState,
  type WorkoutStoreOptions,
  type WorkoutStoreState,
} from '@/types/workout';
import { randomUUID } from '@/utils/uuid';
import { toSaveWorkoutSessionInput } from '@/utils/workout';

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Error desconocido';
}

function emptySet(): ActiveSet {
  return { id: randomUUID(), weightKg: null, reps: null, rpe: null, completed: false };
}

const IDLE_REST = { restTimerSeconds: 0, restEndsAt: null, isRestTimerRunning: false } as const;

/**
 * Crea el store del Workout Player. Sin `db` usa la base de datos de la app (resuelta de forma
 * perezosa: el repositorio aplica su valor por defecto solo al ejecutar la primera consulta).
 * El temporizador de descanso no hace tick aquí: la UI deriva el valor de `restEndsAt`.
 */
export function createWorkoutStore(options: WorkoutStoreOptions = {}) {
  const { db } = options;
  const now = options.now ?? Date.now;

  return create<WorkoutStoreState>()(
    persist(
      (set, get) => {
        /** Aplica `fn` al ejercicio indicado de la sesión activa (no-op si no existe). */
        const updateExercise = (exerciseId: string, fn: (e: ActiveExercise) => ActiveExercise) => {
          const session = get().activeSession;
          if (!session || !session.exercises.some((e) => e.exerciseId === exerciseId)) return;
          set({
            activeSession: {
              ...session,
              exercises: session.exercises.map((e) => (e.exerciseId === exerciseId ? fn(e) : e)),
            },
          });
        };

        const loadPrevious = (exerciseId: string): LastPerformance | null => {
          try {
            return db
              ? repo.getLastPerformanceByExercise(exerciseId, db)
              : repo.getLastPerformanceByExercise(exerciseId);
          } catch {
            return null;
          }
        };

        return {
          activeSession: null,
          previousPerformance: {},
          restDurationSeconds: DEFAULT_REST_SECONDS,
          ...IDLE_REST,
          isSaving: false,
          error: null,

          startSession: (name, routineId = null) => {
            const existing = get().activeSession;
            if (existing) return existing.id;
            const session: ActiveSession = {
              id: randomUUID(),
              name: name?.trim() || DEFAULT_SESSION_NAME,
              routineId,
              startedAt: now(),
              exercises: [],
            };
            set({ activeSession: session, previousPerformance: {}, error: null, ...IDLE_REST });
            return session.id;
          },

          startSessionFromRoutine: (routine) => {
            const existing = get().activeSession;
            if (existing) return existing.id;
            const seen = new Set<string>();
            const ordered = [...routine.exercises]
              .sort((a, b) => a.orderIndex - b.orderIndex)
              .filter((re) => !seen.has(re.exercise.id) && seen.add(re.exercise.id));
            const exercises: ActiveExercise[] = ordered.map((re) => ({
              exerciseId: re.exercise.id,
              name: re.exercise.name,
              muscleGroup: re.exercise.muscleGroup,
              coachNotes: re.exercise.coachNotes,
              sets: Array.from({ length: Math.max(1, re.targetSets) }, emptySet),
              target: {
                sets: re.targetSets,
                reps: re.targetReps,
                restSeconds: re.restSeconds,
                notes: re.notes,
              },
            }));
            const previousPerformance: Record<string, LastPerformance | null> = {};
            for (const e of exercises) previousPerformance[e.exerciseId] = loadPrevious(e.exerciseId);
            const session: ActiveSession = {
              id: randomUUID(),
              name: routine.name.trim() || DEFAULT_SESSION_NAME,
              routineId: routine.id,
              startedAt: now(),
              exercises,
            };
            set({ activeSession: session, previousPerformance, error: null, ...IDLE_REST });
            return session.id;
          },

          addExerciseToSession: (exercise: Exercise) => {
            const session = get().activeSession;
            if (!session || session.exercises.some((e) => e.exerciseId === exercise.id)) return;
            const active: ActiveExercise = {
              exerciseId: exercise.id,
              name: exercise.name,
              muscleGroup: exercise.muscleGroup,
              coachNotes: exercise.coachNotes,
              sets: [emptySet()],
            };
            set((s) => ({
              activeSession: s.activeSession
                ? { ...s.activeSession, exercises: [...s.activeSession.exercises, active] }
                : s.activeSession,
              previousPerformance: {
                ...s.previousPerformance,
                [exercise.id]: loadPrevious(exercise.id),
              },
            }));
          },

          removeExerciseFromSession: (exerciseId) => {
            const session = get().activeSession;
            if (!session) return;
            set({
              activeSession: {
                ...session,
                exercises: session.exercises.filter((e) => e.exerciseId !== exerciseId),
              },
            });
          },

          addSet: (exerciseId) =>
            updateExercise(exerciseId, (e) => {
              const last = e.sets[e.sets.length - 1];
              const next: ActiveSet = {
                ...emptySet(),
                weightKg: last?.weightKg ?? null,
                reps: last?.reps ?? null,
              };
              return { ...e, sets: [...e.sets, next] };
            }),

          updateSet: (exerciseId, setIndex, patch) =>
            updateExercise(exerciseId, (e) => ({
              ...e,
              sets: e.sets.map((s, i) => (i === setIndex ? { ...s, ...patch } : s)),
            })),

          toggleSetCompleted: (exerciseId, setIndex) => {
            const exercise = get().activeSession?.exercises.find((e) => e.exerciseId === exerciseId);
            const target = exercise?.sets[setIndex];
            if (!target) return false;
            if (target.completed) {
              updateExercise(exerciseId, (e) => ({
                ...e,
                sets: e.sets.map((s, i) => (i === setIndex ? { ...s, completed: false } : s)),
              }));
              return false;
            }
            if ((target.reps ?? 0) < 1) return false;
            updateExercise(exerciseId, (e) => ({
              ...e,
              sets: e.sets.map((s, i) =>
                i === setIndex ? { ...s, completed: true, weightKg: s.weightKg ?? 0 } : s,
              ),
            }));
            const rest = exercise?.target?.restSeconds ?? get().restDurationSeconds;
            if (rest > 0) get().startRestTimer(rest);
            return true;
          },

          removeSet: (exerciseId, setIndex) =>
            updateExercise(exerciseId, (e) => ({
              ...e,
              sets: e.sets.filter((_, i) => i !== setIndex),
            })),

          finishSession: (notes) => {
            const session = get().activeSession;
            if (!session) {
              set({ error: 'No hay ningún entrenamiento en curso.' });
              return undefined;
            }
            const input = toSaveWorkoutSessionInput(session, now(), notes);
            if (input.sets.length === 0) {
              set({ error: 'Completa al menos una serie antes de terminar el entrenamiento.' });
              return undefined;
            }
            set({ isSaving: true, error: null });
            try {
              const saved = db ? repo.saveWorkoutSession(input, db) : repo.saveWorkoutSession(input);
              set({
                activeSession: null,
                previousPerformance: {},
                isSaving: false,
                error: null,
                ...IDLE_REST,
              });
              try {
                (options.onSessionSaved ?? emitWorkoutSaved)(saved.id);
              } catch (e) {
                console.warn('onSessionSaved falló:', e);
              }
              return saved.id;
            } catch (e) {
              set({ isSaving: false, error: messageOf(e) });
              return undefined;
            }
          },

          discardSession: () =>
            set({ activeSession: null, previousPerformance: {}, error: null, ...IDLE_REST }),

          startRestTimer: (seconds) => {
            const total = Math.max(1, Math.round(seconds ?? get().restDurationSeconds));
            set({
              restTimerSeconds: total,
              restEndsAt: now() + total * 1000,
              isRestTimerRunning: true,
            });
          },

          addRestTime: (deltaSeconds) => {
            const { restEndsAt, restTimerSeconds } = get();
            if (restEndsAt === null) return;
            const newEnds = restEndsAt + deltaSeconds * 1000;
            if (newEnds - now() <= 0) {
              set({ ...IDLE_REST });
              return;
            }
            set({
              restEndsAt: newEnds,
              restTimerSeconds: Math.max(1, restTimerSeconds + deltaSeconds),
              isRestTimerRunning: true,
            });
          },

          stopRestTimer: () => set({ ...IDLE_REST }),

          setRestDuration: (seconds) =>
            set({ restDurationSeconds: Math.max(1, Math.round(seconds)) }),

          clearError: () => set({ error: null }),
        };
      },
      {
        name: WORKOUT_STORE_PERSIST_KEY,
        version: WORKOUT_STORE_PERSIST_VERSION,
        storage: createJSONStorage(() => options.storage ?? sqliteKvStorage),
        partialize: (s): PersistedWorkoutState => ({
          activeSession: s.activeSession,
          previousPerformance: s.previousPerformance,
          restDurationSeconds: s.restDurationSeconds,
          restTimerSeconds: s.restTimerSeconds,
          restEndsAt: s.restEndsAt,
          isRestTimerRunning: s.isRestTimerRunning,
        }),
      },
    ),
  );
}

export const useWorkoutStore = createWorkoutStore();
