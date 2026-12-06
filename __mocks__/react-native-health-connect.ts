/**
 * Mock manual de `react-native-health-connect` para Jest (ver docs/ARCHITECTURE.md §9).
 *
 * Jest lo usa automáticamente (sin `jest.mock`) porque `__mocks__/` está en `roots`.
 * Nunca toca el módulo nativo. Valores por defecto: SDK disponible e inicializado, sin permisos
 * concedidos, sin registros de peso y inserción correcta. Los tests fijan lo que asevera.
 */

// Valores reales de la librería (SdkAvailabilityStatus y ExerciseType.STRENGTH_TRAINING).
export const SdkAvailabilityStatus = {
  SDK_UNAVAILABLE: 1,
  SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
  SDK_AVAILABLE: 3,
} as const;

export const ExerciseType = {
  STRENGTH_TRAINING: 70,
} as const;

export const getSdkStatus = jest.fn(async (_provider?: string): Promise<number> => SdkAvailabilityStatus.SDK_AVAILABLE);
export const initialize = jest.fn(async (_provider?: string): Promise<boolean> => true);
export const getGrantedPermissions = jest.fn(async (): Promise<unknown[]> => []);
export const requestPermission = jest.fn(async (_permissions: unknown[]): Promise<unknown[]> => []);
export const insertRecords = jest.fn(async (_records: unknown[]): Promise<string[]> => ['mock-record-id']);
export const openHealthConnectSettings = jest.fn((): void => undefined);
export const readRecords = jest.fn(
  async (_recordType: string, _options: unknown): Promise<{ records: unknown[] }> => ({ records: [] }),
);
