import { create } from 'zustand';

import type { AppDatabase } from '@/db/client';
import * as repo from '@/db/repositories/routineRepository';
import {
  RoutineValidationError,
  type RoutineDetail,
  type RoutineInput,
  type RoutineSummary,
} from '@/types/routine';

export type RoutineOriginFilter = 'all' | 'coach' | 'mine';

export interface RoutineStoreFilters {
  search: string;
  onlyCoach: boolean;
  onlyMine: boolean;
}

export interface RoutineStoreState {
  routines: RoutineSummary[];
  filters: RoutineStoreFilters;
  isLoading: boolean;
  error: string | null;
  /** Último error de validación de escritura (para resaltar `field` / `exerciseIndex`). */
  lastValidationError: RoutineValidationError | null;
  loadRoutines: () => void;
  setSearch: (search: string) => void;
  setOriginFilter: (origin: RoutineOriginFilter) => void;
  createRoutine: (input: RoutineInput) => RoutineDetail | undefined;
  updateRoutine: (id: string, input: RoutineInput) => RoutineDetail | undefined;
  duplicateRoutine: (id: string, newName?: string) => RoutineDetail | undefined;
  deleteRoutine: (id: string) => boolean;
  clearError: () => void;
  reset: () => void;
}

const initialFilters: RoutineStoreFilters = { search: '', onlyCoach: false, onlyMine: false };

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Error desconocido';
}

/** Selector auxiliar: filtro de origen actual como valor único. */
export function getOriginFilter(filters: RoutineStoreFilters): RoutineOriginFilter {
  if (filters.onlyCoach && !filters.onlyMine) return 'coach';
  if (filters.onlyMine && !filters.onlyCoach) return 'mine';
  return 'all';
}

/** Sin `db` usa la base de datos de la app (resuelta de forma perezosa). */
export function createRoutineStore(db?: AppDatabase) {
  return create<RoutineStoreState>()((set, get) => {
    const reload = () => {
      set({ isLoading: true });
      try {
        const filters = get().filters;
        set({
          routines: db ? repo.getAllRoutines(filters, db) : repo.getAllRoutines(filters),
          error: null,
          isLoading: false,
        });
      } catch (e) {
        set({ error: messageOf(e), isLoading: false });
      }
    };

    const setFilters = (patch: Partial<RoutineStoreFilters>) => {
      set((s) => ({ filters: { ...s.filters, ...patch } }));
      reload();
    };

    const fail = (e: unknown) =>
      set({
        error: messageOf(e),
        lastValidationError: e instanceof RoutineValidationError ? e : null,
      });

    return {
      routines: [],
      filters: initialFilters,
      isLoading: false,
      error: null,
      lastValidationError: null,
      loadRoutines: reload,
      setSearch: (search) => setFilters({ search }),
      setOriginFilter: (origin) =>
        setFilters({ onlyCoach: origin === 'coach', onlyMine: origin === 'mine' }),
      createRoutine: (input) => {
        set({ error: null, lastValidationError: null });
        try {
          const created = db ? repo.createRoutine(input, db) : repo.createRoutine(input);
          reload();
          return created;
        } catch (e) {
          fail(e);
          return undefined;
        }
      },
      updateRoutine: (id, input) => {
        set({ error: null, lastValidationError: null });
        try {
          const updated = db ? repo.updateRoutine(id, input, db) : repo.updateRoutine(id, input);
          if (!updated) {
            set({ error: 'La rutina ya no existe.' });
            return undefined;
          }
          reload();
          return updated;
        } catch (e) {
          fail(e);
          return undefined;
        }
      },
      duplicateRoutine: (id, newName) => {
        set({ error: null, lastValidationError: null });
        try {
          const copy = db ? repo.duplicateRoutine(id, newName, db) : repo.duplicateRoutine(id, newName);
          if (!copy) {
            set({ error: 'La rutina ya no existe.' });
            return undefined;
          }
          reload();
          return copy;
        } catch (e) {
          fail(e);
          return undefined;
        }
      },
      deleteRoutine: (id) => {
        set({ error: null, lastValidationError: null });
        try {
          const ok = db ? repo.deleteRoutine(id, db) : repo.deleteRoutine(id);
          reload();
          return ok;
        } catch (e) {
          fail(e);
          return false;
        }
      },
      clearError: () => set({ error: null, lastValidationError: null }),
      reset: () =>
        set({ routines: [], filters: initialFilters, isLoading: false, error: null, lastValidationError: null }),
    };
  });
}

export const useRoutineStore = createRoutineStore();
