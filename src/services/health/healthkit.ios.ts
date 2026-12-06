/**
 * Implementación de `HealthService` para Apple HealthKit (iOS) con
 * `@kingstinct/react-native-healthkit` (Nitro Modules). Ver docs/ARCHITECTURE.md §12.
 *
 * Solo la importa `platformService.ios.ts`: el bundle Android/web nunca carga este módulo.
 * Cumple la regla del contrato: NUNCA lanza; los fallos se traducen a valores seguros.
 */
import {
  authorizationStatusFor,
  AuthorizationStatus,
  getMostRecentQuantitySample,
  isHealthDataAvailableAsync,
  requestAuthorization,
  saveWorkoutSample,
  WorkoutActivityType,
} from '@kingstinct/react-native-healthkit';

import {
  HEALTH_SESSION_METADATA_KEY,
  HEALTH_SYNC_VERSION,
  type HealthPermissionStatus,
  type HealthService,
  type HealthSyncResult,
  type HealthWorkoutPayload,
} from '@/services/health/types';

const WORKOUT_TYPE = 'HKWorkoutTypeIdentifier' as const;
const ACTIVE_ENERGY_TYPE = 'HKQuantityTypeIdentifierActiveEnergyBurned' as const;
const BODY_MASS_TYPE = 'HKQuantityTypeIdentifierBodyMass' as const;

const ERROR_UNAVAILABLE = 'Apple Salud no está disponible en este dispositivo.';
const ERROR_NO_PERMISSION = 'RepVault no tiene permiso para guardar entrenamientos en Salud.';
const ERROR_SAVE = 'No se pudo guardar el entrenamiento en Apple Salud.';

function mapAuthorizationStatus(status: AuthorizationStatus): HealthPermissionStatus {
  switch (status) {
    case AuthorizationStatus.sharingAuthorized:
      return 'granted';
    case AuthorizationStatus.sharingDenied:
      return 'denied';
    default:
      return 'not_determined';
  }
}

async function isAvailable(): Promise<boolean> {
  try {
    return (await isHealthDataAvailableAsync()) === true;
  } catch {
    return false;
  }
}

async function getPermissionStatus(): Promise<HealthPermissionStatus> {
  try {
    if (!(await isAvailable())) return 'unavailable';
    return mapAuthorizationStatus(authorizationStatusFor(WORKOUT_TYPE));
  } catch {
    return 'unavailable';
  }
}

async function requestPermissions(): Promise<HealthPermissionStatus> {
  try {
    if (!(await isAvailable())) return 'unavailable';
    await requestAuthorization({
      toShare: [WORKOUT_TYPE, ACTIVE_ENERGY_TYPE],
      toRead: [BODY_MASS_TYPE],
    });
    // El valor devuelto por requestAuthorization solo indica que el diálogo se mostró: el estado
    // real de escritura se consulta aparte (la lectura nunca se revela por privacidad).
    const status = await getPermissionStatus();
    return status === 'not_determined' ? 'denied' : status;
  } catch {
    return 'unavailable';
  }
}

async function saveWorkout(payload: HealthWorkoutPayload): Promise<HealthSyncResult> {
  try {
    if (!(await isAvailable())) return { success: false, error: ERROR_UNAVAILABLE };
    if (mapAuthorizationStatus(authorizationStatusFor(WORKOUT_TYPE)) !== 'granted') {
      return { success: false, error: ERROR_NO_PERMISSION };
    }

    const kcal = payload.estimatedCaloriesKcal;
    const hasEnergy = typeof kcal === 'number' && Number.isFinite(kcal) && kcal > 0;

    // Idempotencia: HealthKit reemplaza el objeto de la misma fuente con el mismo SyncIdentifier
    // y una SyncVersion igual o mayor, en lugar de duplicarlo.
    const metadata = {
      HKMetadataKeySyncIdentifier: payload.sessionId,
      HKMetadataKeySyncVersion: HEALTH_SYNC_VERSION,
      HKMetadataKeyExternalUUID: payload.sessionId,
      [HEALTH_SESSION_METADATA_KEY]: payload.sessionId,
    };

    const quantities = hasEnergy
      ? [
          {
            startDate: payload.startedAt,
            endDate: payload.endedAt,
            quantityType: ACTIVE_ENERGY_TYPE,
            quantity: kcal,
            unit: 'kcal',
            metadata,
          },
        ]
      : [];

    const workout = await saveWorkoutSample(
      WorkoutActivityType.traditionalStrengthTraining,
      quantities,
      payload.startedAt,
      payload.endedAt,
      hasEnergy ? { energyBurned: kcal } : undefined,
      metadata,
    );

    return { success: true, externalId: workout?.uuid };
  } catch {
    return { success: false, error: ERROR_SAVE };
  }
}

async function getLatestBodyWeightKg(): Promise<number | null> {
  try {
    if (!(await isAvailable())) return null;
    const sample = await getMostRecentQuantitySample(BODY_MASS_TYPE, 'kg');
    const value = sample?.quantity;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export const healthKitService: HealthService = {
  getPlatform: () => 'apple_health',
  isAvailable,
  getPermissionStatus,
  requestPermissions,
  saveWorkout,
  getLatestBodyWeightKg,
};
