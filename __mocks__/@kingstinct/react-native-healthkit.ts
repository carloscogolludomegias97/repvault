/**
 * Mock manual de `@kingstinct/react-native-healthkit` para Jest (ver docs/ARCHITECTURE.md §9).
 *
 * Jest lo usa automáticamente (sin `jest.mock`) porque `__mocks__/` está en `roots`.
 * Nunca toca Nitro ni HealthKit. Valores por defecto: Salud disponible, permiso de escritura
 * `notDetermined`, sin peso y guardado correcto. Los tests sobreescriben lo que necesiten con
 * `mockReturnValue` / `mockResolvedValue` (y `jest.resetAllMocks()` restaura estos mismos defaults
 * solo si se re-importa el módulo; por eso cada test debe fijar lo que asevera).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

// Valores numéricos reales de la librería (AuthorizationStatus de HealthKit).
export const AuthorizationStatus = {
  notDetermined: 0,
  sharingDenied: 1,
  sharingAuthorized: 2,
} as const;

export const WorkoutActivityType = {
  traditionalStrengthTraining: 50,
} as const;

export const isHealthDataAvailableAsync = jest.fn(async (): Promise<boolean> => true);
export const authorizationStatusFor = jest.fn((_type: string): number => AuthorizationStatus.notDetermined);
export const requestAuthorization = jest.fn(async (_toRequest: unknown): Promise<boolean> => true);
export const saveWorkoutSample = jest.fn(async (..._args: any[]): Promise<{ uuid: string }> => ({
  uuid: 'mock-workout-uuid',
}));
export const getMostRecentQuantitySample = jest.fn(
  async (_type: string, _unit: string): Promise<{ quantity: number } | null> => null,
);
