/**
 * Verifica que los mocks manuales de `__mocks__/` (raíz) se aplican sin `jest.mock`: importar las
 * librerías nativas nunca debe tocar código nativo.
 */
import * as healthKitLib from '@kingstinct/react-native-healthkit';
import * as healthConnectLib from 'react-native-health-connect';

describe('mocks manuales de librerías nativas', () => {
  it('HealthKit usa el mock de __mocks__/@kingstinct', () => {
    expect(jest.isMockFunction(healthKitLib.isHealthDataAvailableAsync)).toBe(true);
    expect(jest.isMockFunction(healthKitLib.saveWorkoutSample)).toBe(true);
    expect(healthKitLib.AuthorizationStatus.sharingAuthorized).toBe(2);
  });

  it('Health Connect usa el mock de __mocks__/react-native-health-connect', () => {
    expect(jest.isMockFunction(healthConnectLib.getSdkStatus)).toBe(true);
    expect(jest.isMockFunction(healthConnectLib.insertRecords)).toBe(true);
    expect(healthConnectLib.SdkAvailabilityStatus.SDK_AVAILABLE).toBe(3);
  });

  it('los valores por defecto resuelven sin lanzar', async () => {
    await expect(healthKitLib.isHealthDataAvailableAsync()).resolves.toBe(true);
    await expect(healthConnectLib.getGrantedPermissions()).resolves.toEqual([]);
  });
});
