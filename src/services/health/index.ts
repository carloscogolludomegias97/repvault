/**
 * API pública del módulo de salud. Ver docs/ARCHITECTURE.md §12.
 *
 * `healthService` es el servicio de la plataforma (HealthKit en iOS, Health Connect en Android,
 * `unsupportedHealthService` en web). Los stores deben usar `getHealthService()` (inyectable)
 * en lugar de capturar `healthService`.
 */
export { buildHealthWorkoutPayload, DEFAULT_BODY_WEIGHT_KG, estimateStrengthCaloriesKcal } from './calories';
export { platformHealthService as healthService } from './platformService';
export { getHealthService, setHealthServiceForTesting } from './registry';
export * from './types';
export { UNSUPPORTED_HEALTH_ERROR, unsupportedHealthService } from './unsupported';
