/**
 * Implementación de `HealthService` para Google Health Connect (Android) con
 * `react-native-health-connect`. Ver docs/ARCHITECTURE.md §12.
 *
 * Solo la importa `platformService.android.ts`. NUNCA lanza: los fallos se traducen a valores
 * seguros según el contrato de `types.ts`.
 *
 * Calorías: se escriben como `TotalCaloriesBurned` (permiso `WRITE_TOTAL_CALORIES_BURNED`, decisión
 * de producto) y NO como `ActiveCaloriesBurned`; por eso se usa un sufijo propio de `clientRecordId`
 * en lugar de `HEALTH_CALORIES_RECORD_SUFFIX` (':active_kcal') de `types.ts`.
 */
import {
  ExerciseType,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  insertRecords,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  SdkAvailabilityStatus,
  type Permission,
} from 'react-native-health-connect';

import {
  nextHealthSyncVersion,
  type HealthPermissionStatus,
  type HealthService,
  type HealthSyncResult,
  type HealthWorkoutPayload,
} from '@/services/health/types';

/** Sufijo del `clientRecordId` del registro `TotalCaloriesBurned`. */
export const HEALTH_CONNECT_TOTAL_CALORIES_SUFFIX = ':total_kcal';

const PERMISSIONS: Permission[] = [
  { accessType: 'write', recordType: 'ExerciseSession' },
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'write', recordType: 'TotalCaloriesBurned' },
  { accessType: 'read', recordType: 'Weight' },
];

const ERROR_UNAVAILABLE = 'Health Connect no está disponible en este dispositivo.';
const ERROR_NO_PERMISSION = 'RepVault no tiene permiso para guardar entrenamientos en Health Connect.';
const ERROR_SAVE = 'No se pudo guardar el entrenamiento en Health Connect.';

let initPromise: Promise<boolean> | null = null;

/** `getSdkStatus` + `initialize()` (una sola vez con éxito; un fallo permite reintentar). */
function ensureReady(): Promise<boolean> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const status = await getSdkStatus();
        if (status !== SdkAvailabilityStatus.SDK_AVAILABLE) return false;
        return (await initialize()) === true;
      } catch {
        return false;
      }
    })().then((ok) => {
      if (!ok) initPromise = null;
      return ok;
    });
  }
  return initPromise;
}

/** Solo para tests. */
export function resetHealthConnectForTesting(): void {
  initPromise = null;
}

function hasWriteExercise(granted: readonly Permission[]): boolean {
  return granted.some((p) => p.recordType === 'ExerciseSession' && p.accessType === 'write');
}

async function isAvailable(): Promise<boolean> {
  return ensureReady();
}

async function getPermissionStatus(): Promise<HealthPermissionStatus> {
  try {
    if (!(await ensureReady())) return 'unavailable';
    const granted = (await getGrantedPermissions()) as Permission[];
    // Health Connect no distingue "denegado" de "nunca pedido".
    return hasWriteExercise(granted) ? 'granted' : 'not_determined';
  } catch {
    return 'unavailable';
  }
}

async function requestPermissions(): Promise<HealthPermissionStatus> {
  try {
    if (!(await ensureReady())) return 'unavailable';
    const granted = (await requestPermission(PERMISSIONS)) as Permission[];
    return hasWriteExercise(granted) ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

async function saveWorkout(payload: HealthWorkoutPayload): Promise<HealthSyncResult> {
  try {
    if (!(await ensureReady())) return { success: false, error: ERROR_UNAVAILABLE };
    const granted = (await getGrantedPermissions()) as Permission[];
    if (!hasWriteExercise(granted)) return { success: false, error: ERROR_NO_PERMISSION };

    const startTime = payload.startedAt.toISOString();
    const endTime = payload.endedAt.toISOString();
    const kcal = payload.estimatedCaloriesKcal;
    const hasEnergy = typeof kcal === 'number' && Number.isFinite(kcal) && kcal > 0;

    // Idempotencia: insertar con el mismo clientRecordId actualiza en lugar de duplicar, pero solo
    // si clientRecordVersion es MAYOR que la del registro existente: se usa una versión creciente.
    const version = nextHealthSyncVersion();
    const records: Parameters<typeof insertRecords>[0] = [
      {
        recordType: 'ExerciseSession',
        exerciseType: ExerciseType.STRENGTH_TRAINING,
        title: payload.name,
        startTime,
        endTime,
        metadata: { clientRecordId: payload.sessionId, clientRecordVersion: version },
      },
    ];
    // Sin permiso de escritura de calorías la inserción del lote fallaría entera: solo se añade
    // si está concedido.
    const canWriteCalories = granted.some(
      (p) => p.recordType === 'TotalCaloriesBurned' && p.accessType === 'write',
    );
    if (hasEnergy && canWriteCalories) {
      records.push({
        recordType: 'TotalCaloriesBurned',
        energy: { value: kcal, unit: 'kilocalories' },
        startTime,
        endTime,
        metadata: {
          clientRecordId: `${payload.sessionId}${HEALTH_CONNECT_TOTAL_CALORIES_SUFFIX}`,
          clientRecordVersion: version,
        },
      });
    }

    const ids = await insertRecords(records);
    return { success: true, externalId: ids?.[0] };
  } catch {
    return { success: false, error: ERROR_SAVE };
  }
}

async function openSettings(): Promise<void> {
  try {
    openHealthConnectSettings();
  } catch {
    // nunca lanza
  }
}

async function getLatestBodyWeightKg(): Promise<number | null> {
  try {
    if (!(await ensureReady())) return null;
    const now = new Date();
    const { records } = await readRecords('Weight', {
      timeRangeFilter: {
        operator: 'between',
        startTime: new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000).toISOString(),
        endTime: now.toISOString(),
      },
      ascendingOrder: false,
      pageSize: 1,
    });
    const value = records?.[0]?.weight?.inKilograms;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export const healthConnectService: HealthService = {
  getPlatform: () => 'health_connect',
  isAvailable,
  getPermissionStatus,
  requestPermissions,
  saveWorkout,
  getLatestBodyWeightKg,
  openSettings,
};
