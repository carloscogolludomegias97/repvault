import { create } from 'zustand';

import type { AppDatabase } from '@/db/client';
import * as repo from '@/db/repositories/exerciseRepository';
import type { CreateExerciseInput, UpdateExerciseInput } from '@/db/repositories/exerciseRepository';
import type { Exercise, MuscleGroup } from '@/db/schema';

export interface ExerciseStoreFilters {
  search: string;
  muscleGroup: MuscleGroup | null;
  onlyCoach: boolean;
}

export interface ExerciseStoreState {
  exercises: Exercise[];
  filters: ExerciseStoreFilters;
  isLoading: boolean;
  error: string | null;
  loadExercises: () => void;
  setSearch: (search: string) => void;
  setMuscleGroup: (group: MuscleGroup | null) => void;
  toggleOnlyCoach: () => void;
  createExercise: (data: CreateExerciseInput) => Exercise | undefined;
  updateExercise: (id: string, data: UpdateExerciseInput) => Exercise | undefined;
  deleteExercise: (id: string) => boolean;
  clearError: () => void;
  reset: () => void;
}

const initialFilters: ExerciseStoreFilters = { search: '', muscleGroup: null, onlyCoach: false };

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Error desconocido';
}

/**
 * Crea un store de ejercicios. Sin `db` usa la base de datos de la app (resuelta de
 * forma perezosa, solo al ejecutar la primera consulta).
 */
export function createExerciseStore(db?: AppDatabase) {
  return create<ExerciseStoreState>()((set, get) => {
    const query = () => {
      const { search, muscleGroup, onlyCoach } = get().filters;
      const filters = { search, muscleGroup: muscleGroup ?? undefined, onlyCoach };
      return db ? repo.getAllExercises(filters, db) : repo.getAllExercises(filters);
    };

    const reload = () => {
      set({ isLoading: true });
      try {
        set({ exercises: query(), error: null, isLoading: false });
      } catch (e) {
        set({ error: messageOf(e), isLoading: false });
      }
    };

    const setFilters = (patch: Partial<ExerciseStoreFilters>) => {
      set((s) => ({ filters: { ...s.filters, ...patch } }));
      reload();
    };

    return {
      exercises: [],
      filters: initialFilters,
      isLoading: false,
      error: null,
      loadExercises: reload,
      setSearch: (search) => setFilters({ search }),
      setMuscleGroup: (muscleGroup) => setFilters({ muscleGroup }),
      toggleOnlyCoach: () => setFilters({ onlyCoach: !get().filters.onlyCoach }),
      createExercise: (data) => {
        try {
          const created = db ? repo.createExercise(data, db) : repo.createExercise(data);
          reload();
          return created;
        } catch (e) {
          set({ error: messageOf(e) });
          return undefined;
        }
      },
      updateExercise: (id, data) => {
        try {
          const updated = db ? repo.updateExercise(id, data, db) : repo.updateExercise(id, data);
          reload();
          return updated;
        } catch (e) {
          set({ error: messageOf(e) });
          return undefined;
        }
      },
      deleteExercise: (id) => {
        try {
          const ok = db ? repo.deleteExercise(id, db) : repo.deleteExercise(id);
          reload();
          return ok;
        } catch (e) {
          set({ error: messageOf(e) });
          return false;
        }
      },
      clearError: () => set({ error: null }),
      reset: () => set({ exercises: [], filters: initialFilters, isLoading: false, error: null }),
    };
  });
}

export const useExerciseStore = createExerciseStore();
