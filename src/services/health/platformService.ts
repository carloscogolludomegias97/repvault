/**
 * Resolución por plataforma del servicio de salud (Metro elige el fichero por sufijo):
 * - `platformService.ios.ts`     → HealthKit        (lo crea native-health)
 * - `platformService.android.ts` → Health Connect   (lo crea native-health)
 * - `platformService.ts` (este)  → fallback: web y TypeScript (tsc solo ve este fichero al
 *   resolver `./platformService`).
 *
 * Los tres DEBEN exportar exactamente `platformHealthService: HealthService`.
 *
 * Jest: jest-expo usa `haste.defaultPlatform = 'ios'`, así que resolvería `.ios.ts`. `jest.setup.js`
 * mockea este módulo globalmente con `unsupportedHealthService` para que ningún test cargue
 * módulos nativos. Los tests de las implementaciones importan `./healthkit` / `./healthConnect`
 * directamente con la librería nativa mockeada.
 */
import type { HealthService } from '@/services/health/types';
import { unsupportedHealthService } from '@/services/health/unsupported';

export const platformHealthService: HealthService = unsupportedHealthService;
