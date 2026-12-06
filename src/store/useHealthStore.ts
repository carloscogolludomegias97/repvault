import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import * as repo from '@/db/repositories/workoutRepository';
import { buildHealthWorkoutPayload } from '@/services/health/calories';
import { getHealthService } from '@/services/health/registry';
import type { HealthPermissionStatus, HealthPlatform, HealthService } from '@/services/health/types';
import { sqliteKvStorage } from '@/store/persistStorage';
import { onWorkoutSaved } from '@/store/workoutEvents';
import {
  HEALTH_STORE_PERSIST_KEY,
  HEALTH_STORE_PERSIST_VERSION,
  type HealthStoreApi,
  type HealthStoreOptions,
  type HealthStoreState,
  type HealthSyncSummary,
  type PersistedHealthState,
} from '@/types/health';

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Error desconocido';
}

/**
 * Crea el store de Salud. El servicio se resuelve en cada llamada (`options.service ?? getHealthService()`).
 * Ver docs/ARCHITECTURE.md §12.5.
 */
export function createHealthStore(options: HealthStoreOptions = {}) {
  const { db } = options;
  const now = options.now ?? Date.now;
  const service = (): HealthService => options.service ?? getHealthService();
  const inFlight = new Set<string>();
  const initialPlatform = (): HealthPlatform => {
    try {
      return service().getPlatform();
    } catch {
      return 'unsupported';
    }
  };

  return create<HealthStoreState>()(
    persist(
      (set, get) => {
        const countUnsynced = (): number => {
          try {
            return (db ? repo.getUnsyncedSessions(db) : repo.getUnsyncedSessions()).length;
          } catch (e) {
            console.warn('No se pudo contar las sesiones pendientes:', e);
            return get().unsyncedCount;
          }
        };
        const refreshCount = () => set({ unsyncedCount: countUnsynced() });

        const readWeight = async (): Promise<void> => {
          try {
            const w = await service().getLatestBodyWeightKg();
            if (w !== null && Number.isFinite(w) && w > 0) set({ latestWeightKg: w });
          } catch {
            // best-effort
          }
        };

        return {
          autoSyncEnabled: true,
          lastSyncAt: null,
          latestWeightKg: null,
          platform: initialPlatform(),
          permissionStatus: 'not_determined',
          unsyncedCount: 0,
          isSyncing: false,
          error: null,

          checkStatus: async () => {
            try {
              const svc = service();
              const platform = svc.getPlatform();
              const available = await svc.isAvailable();
              const permissionStatus: HealthPermissionStatus = available
                ? await svc.getPermissionStatus()
                : 'unavailable';
              set({ platform, permissionStatus, unsyncedCount: countUnsynced() });
              if (permissionStatus === 'granted') await readWeight();
            } catch (e) {
              set({ permissionStatus: 'unavailable', unsyncedCount: countUnsynced(), error: messageOf(e) });
            }
          },

          connectHealth: async () => {
            let status: HealthPermissionStatus;
            try {
              status = await service().requestPermissions();
            } catch (e) {
              set({ permissionStatus: 'unavailable', error: messageOf(e) });
              return 'unavailable';
            }
            set({ permissionStatus: status, error: null });
            if (status === 'granted') {
              set({ autoSyncEnabled: true });
              await readWeight();
              await get().syncAllPending();
            }
            return status;
          },

          toggleAutoSync: () => {
            const enabled = !get().autoSyncEnabled;
            set({ autoSyncEnabled: enabled });
            if (enabled && get().permissionStatus === 'granted') void get().syncAllPending();
          },

          syncSession: async (sessionId) => {
            if (inFlight.has(sessionId)) return false;
            inFlight.add(sessionId);
            try {
              const row = db ? repo.getWorkoutSessionById(sessionId, db) : repo.getWorkoutSessionById(sessionId);
              if (!row) return false;
              if (row.syncedToHealth) return true;
              if (!row.endedAt) return false;
              if (get().permissionStatus !== 'granted') {
                await get().checkStatus();
                if (get().permissionStatus !== 'granted') return false;
              }
              const payload = buildHealthWorkoutPayload(row, get().latestWeightKg);
              if (!payload) return false;
              const result = await service().saveWorkout(payload);
              if (!result.success) {
                set({ error: result.error ?? 'No se pudo sincronizar con Salud.' });
                return false;
              }
              if (db) repo.markSessionSynced(sessionId, db);
              else repo.markSessionSynced(sessionId);
              set({ lastSyncAt: now(), error: null });
              return true;
            } catch (e) {
              set({ error: messageOf(e) });
              return false;
            } finally {
              inFlight.delete(sessionId);
              refreshCount();
            }
          },

          syncAllPending: async (): Promise<HealthSyncSummary> => {
            const summary: HealthSyncSummary = { synced: 0, failed: 0 };
            if (get().isSyncing || get().permissionStatus !== 'granted') return summary;
            set({ isSyncing: true });
            try {
              const pending = db ? repo.getUnsyncedSessions(db) : repo.getUnsyncedSessions();
              for (const s of pending) {
                if (inFlight.has(s.id)) continue;
                if (await get().syncSession(s.id)) summary.synced += 1;
                else summary.failed += 1;
              }
            } catch (e) {
              set({ error: messageOf(e) });
            } finally {
              set({ isSyncing: false });
              refreshCount();
            }
            return summary;
          },

          openHealthSettings: async () => {
            try {
              await service().openSettings();
            } catch (e) {
              console.warn('No se pudieron abrir los ajustes de Salud:', e);
            }
          },

          clearError: () => set({ error: null }),
        };
      },
      {
        name: HEALTH_STORE_PERSIST_KEY,
        version: HEALTH_STORE_PERSIST_VERSION,
        storage: createJSONStorage(() => options.storage ?? sqliteKvStorage),
        partialize: (state): PersistedHealthState => ({
          autoSyncEnabled: state.autoSyncEnabled,
          lastSyncAt: state.lastSyncAt,
          latestWeightKg: state.latestWeightKg,
        }),
      },
    ),
  );
}

/** Store global de la app. */
export const useHealthStore = createHealthStore();

/**
 * Arranca la sincronización automática: estado inicial, evento de sesión guardada y vuelta al
 * primer plano. Devuelve la función de limpieza.
 */
export function startHealthAutoSync(store: HealthStoreApi = useHealthStore): () => void {
  const syncIfNeeded = async () => {
    const s = store.getState();
    if (s.autoSyncEnabled && s.permissionStatus === 'granted') await s.syncAllPending();
  };
  const refresh = async () => {
    await store.getState().checkStatus();
    await syncIfNeeded();
  };

  void refresh();

  const unsubscribeSaved = onWorkoutSaved((id) => {
    const s = store.getState();
    if (s.autoSyncEnabled) void s.syncSession(id);
    else void s.checkStatus();
  });
  const appStateSub = AppState.addEventListener('change', (next) => {
    if (next === 'active') void refresh();
  });

  return () => {
    unsubscribeSaved();
    appStateSub.remove();
  };
}
