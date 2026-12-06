/**
 * Contrato común de salud (Fase 4): Apple HealthKit (iOS) y Google Health Connect (Android).
 *
 * Ver docs/ARCHITECTURE.md §12 "Integración con Salud".
 *
 * REGLAS DEL CONTRATO (obligatorias para toda implementación de `HealthService`):
 *
 * 1. NUNCA lanzan ni rechazan promesas. Todo error (módulo nativo ausente, permiso denegado,
 *    excepción de la librería, timeout) se captura y se traduce a:
 *    - `isAvailable()` → `false`
 *    - `getPermissionStatus()` / `requestPermissions()` → `'unavailable'` (o `'denied'`)
 *    - `saveWorkout()` → `{ success: false, error }` (mensaje en español, legible por la usuaria)
 *    - `getLatestBodyWeightKg()` → `null`
 *    Los llamadores (stores) pueden confiar en ello, pero igualmente envuelven en try/catch.
 *
 * 2. `saveWorkout` es IDEMPOTENTE por `payload.sessionId` en la medida en que la plataforma lo
 *    permita, para que un reintento (app cerrada tras escribir en salud pero antes de marcar
 *    `synced_to_health` en SQLite) no duplique el entrenamiento:
 *    - HealthKit: metadata `HKMetadataKeySyncIdentifier = sessionId` +
 *      `HKMetadataKeySyncVersion = nextHealthSyncVersion()` (HealthKit sustituye el objeto con el mismo
 *      identificador de sincronización de la misma app SOLO si la versión nueva es MAYOR; con una
 *      versión igual o menor lo rechaza, por eso la versión crece en cada intento), además de
 *      `HKMetadataKeyExternalUUID = sessionId` y la clave propia `HEALTH_SESSION_METADATA_KEY`.
 *    - Health Connect: `metadata.clientRecordId = sessionId` (ejercicio) y
 *      `` `${sessionId}${HEALTH_CALORIES_RECORD_SUFFIX}` `` (calorías), con
 *      `metadata.clientRecordVersion = nextHealthSyncVersion()` (inserción = upsert por clientRecordId;
 *      Health Connect solo actualiza un registro existente si la versión es mayor).
 *
 * 3. Estado de permisos: la fuente de verdad es el permiso de ESCRITURA de entrenamientos.
 *    - iOS: HealthKit NO revela si se concedió un permiso de LECTURA (por privacidad, una lectura
 *      denegada simplemente devuelve vacío). Solo `authorizationStatusFor(workoutType)` es fiable:
 *      `sharingAuthorized` → `'granted'`, `sharingDenied` → `'denied'`,
 *      `notDetermined` → `'not_determined'`. La lectura del peso es best-effort (si devuelve vacío
 *      → `null`, y las calorías se estiman con el peso por defecto).
 *    - Android: `'granted'` si `getGrantedPermissions()` incluye la escritura de ExerciseSession.
 *      Health Connect no distingue "denegado" de "nunca pedido": `getPermissionStatus` devuelve
 *      `'not_determined'`; `requestPermissions` devuelve `'denied'` si tras el diálogo sigue sin
 *      concederse (el sistema deja de mostrarlo tras 2 rechazos: la UI debe sugerir abrir Ajustes
 *      de Health Connect).
 *    - Plataforma o SDK no disponible (web, iPad sin Salud, Health Connect no instalado) →
 *      `'unavailable'`.
 */

export type HealthPlatform = 'apple_health' | 'health_connect' | 'unsupported';

export type HealthPermissionStatus = 'granted' | 'denied' | 'not_determined' | 'unavailable';

/** Entrenamiento a exportar. Se construye con `buildHealthWorkoutPayload` (calories.ts). */
export interface HealthWorkoutPayload {
  /** PK de `workout_sessions`. Clave de idempotencia en la plataforma de salud. */
  sessionId: string;
  /** Nombre visible (p. ej. nombre de la rutina o "Entrenamiento libre"). */
  name: string;
  startedAt: Date;
  /** >= startedAt. */
  endedAt: Date;
  /** >= 0. */
  durationSeconds: number;
  /** Kcal activas estimadas. Si falta o no es > 0, la implementación NO escribe energía. */
  estimatedCaloriesKcal?: number;
}

export interface HealthSyncResult {
  success: boolean;
  /** UUID de HealthKit o id de registro de Health Connect, si la plataforma lo devuelve. */
  externalId?: string;
  /** Mensaje en español cuando `success === false`. */
  error?: string;
}

export interface HealthService {
  /** Síncrono y sin efectos: identifica la implementación. */
  getPlatform(): HealthPlatform;
  /** HealthKit: `isHealthDataAvailable()`. Health Connect: `getSdkStatus() === SDK_AVAILABLE` + `initialize()`. */
  isAvailable(): Promise<boolean>;
  /** Consulta sin mostrar UI. Ver regla 3. */
  getPermissionStatus(): Promise<HealthPermissionStatus>;
  /**
   * Muestra el diálogo del sistema (escritura de entrenamientos + energía activa, lectura de peso)
   * y devuelve el estado resultante del permiso de escritura de entrenamientos.
   */
  requestPermissions(): Promise<HealthPermissionStatus>;
  /** Escribe el entrenamiento (fuerza tradicional) y sus calorías. Idempotente por `sessionId`. */
  saveWorkout(payload: HealthWorkoutPayload): Promise<HealthSyncResult>;
  /** Peso corporal más reciente en kg, o `null` (sin permiso, sin datos o error). */
  getLatestBodyWeightKg(): Promise<number | null>;
  /**
   * Abre los ajustes donde la usuaria puede conceder/revocar el acceso (Health Connect en Android,
   * app Salud / Ajustes en iOS). Nunca lanza ni rechaza; en `unsupported` es un no-op.
   */
  openSettings(): Promise<void>;
}

let lastSyncVersion = 0;

/**
 * Versión de registro enviada como SyncVersion (HealthKit) / clientRecordVersion (Health Connect).
 * Estrictamente creciente en cada intento de guardado (epoch en ms, y +1 si hay dos llamadas en el
 * mismo ms): ambas plataformas solo reemplazan un objeto existente si la versión es MAYOR, así que
 * un reintento tras un cierre inesperado sustituye el registro previo en vez de duplicarlo o ser
 * rechazado. No depende del payload.
 */
export function nextHealthSyncVersion(): number {
  lastSyncVersion = Math.max(Date.now(), lastSyncVersion + 1);
  return lastSyncVersion;
}

/** Clave de metadata propia (HealthKit) con el id de la sesión. */
export const HEALTH_SESSION_METADATA_KEY = 'repvault_session_id';

/**
 * Sufijo del identificador de la muestra de energía activa: `HKMetadataKeySyncIdentifier` de la
 * muestra `ActiveEnergyBurned` en HealthKit (distinto del del workout). Health Connect usa su propio
 * sufijo `':total_kcal'` (ver `healthConnect.android.ts`).
 */
export const HEALTH_CALORIES_RECORD_SUFFIX = ':active_kcal';
