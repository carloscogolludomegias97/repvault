/**
 * Implementación nula de `HealthService`: web, Jest y cualquier plataforma sin salud nativa.
 * No importa ningún módulo nativo.
 */
import type { HealthService } from '@/services/health/types';

export const UNSUPPORTED_HEALTH_ERROR = 'La integración con Salud no está disponible en este dispositivo.';

export const unsupportedHealthService: HealthService = {
  getPlatform: () => 'unsupported',
  isAvailable: async () => false,
  getPermissionStatus: async () => 'unavailable',
  requestPermissions: async () => 'unavailable',
  saveWorkout: async () => ({ success: false, error: UNSUPPORTED_HEALTH_ERROR }),
  getLatestBodyWeightKg: async () => null,
  openSettings: async () => undefined,
};
