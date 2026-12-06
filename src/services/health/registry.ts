/**
 * Punto de inyección del servicio de salud. Los stores llaman a `getHealthService()` en cada uso
 * (no lo capturan al importar) para que los tests puedan sustituirlo.
 */
import { platformHealthService } from '@/services/health/platformService';
import type { HealthService } from '@/services/health/types';

let override: HealthService | null = null;

/** Servicio activo: el de prueba si se fijó uno; si no, el de la plataforma. */
export function getHealthService(): HealthService {
  return override ?? platformHealthService;
}

/** Solo tests. `null` restaura el servicio de la plataforma. */
export function setHealthServiceForTesting(service: HealthService | null): void {
  override = service;
}
