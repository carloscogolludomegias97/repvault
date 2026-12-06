/**
 * Contratos de la integración con Salud (Fase 4) del lado de la app: store y repositorio.
 * El contrato del servicio nativo está en `src/services/health/types.ts`.
 *
 * Ver docs/ARCHITECTURE.md §12.
 */
import type { StateStorage } from 'zustand/middleware';

import type { AppDatabase } from '@/db/client';
import type { WorkoutSession } from '@/db/schema';
import type { HealthPermissionStatus, HealthPlatform, HealthService } from '@/services/health/types';

export type { HealthPermissionStatus, HealthPlatform, HealthService } from '@/services/health/types';

// ---------------------------------------------------------------------------
// Repositorio (añadidos a src/db/repositories/workoutRepository.ts)
// ---------------------------------------------------------------------------

/** Totales para la pantalla de Perfil. */
export interface GlobalStats {
  /** Sesiones terminadas (`ended_at IS NOT NULL`). */
  totalWorkouts: number;
  /** Σ weightKg × reps de las series completadas de sesiones terminadas. */
  totalVolumeKg: number;
  /** Ejercicios de la biblioteca (filas de `exercises`). */
  totalExercises: number;
}

/**
 * Firmas que añade mobile-dev a `workoutRepository.ts`
 * (cada función recibe `db: AppDatabase = appDb` como último parámetro).
 */
export interface HealthRepositoryContract {
  /** Fila de la sesión, o `undefined`. Sin series (más barato que `getWorkoutSessionDetail`). */
  getWorkoutSessionById(sessionId: string): WorkoutSession | undefined;
  /**
   * `UPDATE workout_sessions SET synced_to_health = 1 WHERE id = ?`.
   * `true` si existe la sesión (aunque ya estuviera marcada), `false` si no existe.
   */
  markSessionSynced(sessionId: string): boolean;
  /** Terminadas (`ended_at IS NOT NULL`) y `synced_to_health = 0`, la más antigua primero (`ended_at ASC`). */
  getUnsyncedSessions(): WorkoutSession[];
  getGlobalStats(): GlobalStats;
}

// ---------------------------------------------------------------------------
// Store (src/store/useHealthStore.ts)
// ---------------------------------------------------------------------------

export const HEALTH_STORE_PERSIST_KEY = 'repvault-health';
export const HEALTH_STORE_PERSIST_VERSION = 1;

export interface HealthStoreOptions {
  /** BD; por defecto la de la app (perezosa, como en `createWorkoutStore`). */
  db?: AppDatabase;
  /** Servicio fijo (tests). Si falta se usa `getHealthService()` en CADA llamada, nunca capturado al crear. */
  service?: HealthService;
  /** Almacenamiento de `persist`; por defecto `sqliteKvStorage`. Tests: `createMemoryStorage()`. */
  storage?: StateStorage;
  /** Reloj (epoch ms); por defecto `Date.now`. */
  now?: () => number;
}

/** Subconjunto persistido en el kv-store (`partialize`). JSON puro. */
export interface PersistedHealthState {
  /** Por defecto `true`: solo tiene efecto con `permissionStatus === 'granted'`. */
  autoSyncEnabled: boolean;
  /** Epoch ms de la última exportación correcta, o `null`. */
  lastSyncAt: number | null;
  /** Último peso leído de la plataforma (caché para estimar calorías). */
  latestWeightKg: number | null;
}

export interface HealthSyncSummary {
  synced: number;
  failed: number;
}

export interface HealthStoreState extends PersistedHealthState {
  // --- No persistido ---
  /** Inicial: `getPlatform()` síncrono del servicio (evita parpadear "Salud no disponible"). */
  platform: HealthPlatform;
  /** Inicial `'not_determined'` hasta el primer `checkStatus()`. */
  permissionStatus: HealthPermissionStatus;
  /** Sesiones terminadas pendientes de exportar (`getUnsyncedSessions().length`). */
  unsyncedCount: number;
  isSyncing: boolean;
  /** Último error (español) o `null`. */
  error: string | null;

  /**
   * Refresca `platform`, `permissionStatus` (sin UI), `unsyncedCount` y, si está concedido,
   * `latestWeightKg` (best-effort; un `null` no borra el valor cacheado). Nunca lanza.
   */
  checkStatus: () => Promise<void>;
  /**
   * Pide permisos (diálogo del sistema). Si queda `'granted'`: `autoSyncEnabled = true`,
   * lee el peso y lanza `syncAllPending()` (backfill del historial). Devuelve el estado final.
   */
  connectHealth: () => Promise<HealthPermissionStatus>;
  /** Alterna `autoSyncEnabled`. Al activarlo con permiso concedido lanza `syncAllPending()`. */
  toggleAutoSync: () => void;
  /**
   * Exporta UNA sesión. `true` si queda sincronizada (incluido si ya lo estaba).
   * `false` si: ya hay un sync en vuelo de esa sesión, no existe/no está terminada, sin permiso
   * (tras un `checkStatus()` si el estado cacheado no es `'granted'`), o `saveWorkout` falla.
   * Solo marca `synced_to_health` cuando `saveWorkout` devuelve `success: true`. Nunca lanza.
   */
  syncSession: (sessionId: string) => Promise<boolean>;
  /**
   * Exporta secuencialmente todas las pendientes (más antigua primero). Si ya hay un
   * `syncAllPending` en curso o no hay permiso, devuelve `{ synced: 0, failed: 0 }`. Las sesiones
   * que ya están en vuelo (otro `syncSession`) se omiten sin contarlas como fallidas. Nunca lanza.
   */
  syncAllPending: () => Promise<HealthSyncSummary>;
  /** Abre los ajustes de Salud (Health Connect / app Salud). Nunca lanza. */
  openHealthSettings: () => Promise<void>;
  clearError: () => void;
}

/** Instancia mínima que necesita `startHealthAutoSync` (permite inyectar un store de test). */
export interface HealthStoreApi {
  getState: () => HealthStoreState;
}
