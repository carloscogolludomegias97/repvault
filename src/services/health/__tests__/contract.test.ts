/**
 * Contrato común (types.ts, regla 1): con la librería nativa rota, las implementaciones de
 * HealthKit y Health Connect nunca lanzan ni rechazan; devuelven los valores seguros.
 */
import * as hk from '@kingstinct/react-native-healthkit';
import * as hc from 'react-native-health-connect';

import { healthConnectService, resetHealthConnectForTesting } from '../healthConnect.android';
import { healthKitService } from '../healthkit.ios';
import type { HealthService, HealthWorkoutPayload } from '../types';

const payload: HealthWorkoutPayload = {
  sessionId: 'sess-1',
  name: 'Pierna',
  startedAt: new Date('2026-01-01T10:00:00Z'),
  endedAt: new Date('2026-01-01T11:00:00Z'),
  durationSeconds: 3600,
  estimatedCaloriesKcal: 250,
};

const fail = () => {
  throw new Error('native boom');
};
const rejectWith = () => Promise.reject(new Error('native boom'));

function breakHealthKit() {
  const m = hk as unknown as Record<string, jest.Mock>;
  for (const fn of ['isHealthDataAvailableAsync', 'requestAuthorization', 'saveWorkoutSample', 'getMostRecentQuantitySample']) {
    m[fn].mockImplementation(rejectWith);
  }
  m.authorizationStatusFor.mockImplementation(fail);
}

function breakHealthConnect() {
  const m = hc as unknown as Record<string, jest.Mock>;
  for (const fn of ['getSdkStatus', 'initialize', 'getGrantedPermissions', 'requestPermission', 'insertRecords', 'readRecords']) {
    m[fn].mockImplementation(rejectWith);
  }
}

describe.each<[string, HealthService, () => void]>([
  ['HealthKit', healthKitService, breakHealthKit],
  ['Health Connect', healthConnectService, breakHealthConnect],
])('%s con la librería nativa fallando', (_name, service, breakLib) => {
  beforeEach(() => {
    resetHealthConnectForTesting();
    breakLib();
  });

  it('isAvailable resuelve false', async () => {
    await expect(service.isAvailable()).resolves.toBe(false);
  });

  it('getPermissionStatus y requestPermissions resuelven unavailable', async () => {
    await expect(service.getPermissionStatus()).resolves.toBe('unavailable');
    await expect(service.requestPermissions()).resolves.toBe('unavailable');
  });

  it('saveWorkout resuelve success:false con error legible', async () => {
    const result = await service.saveWorkout(payload);
    expect(result.success).toBe(false);
    expect(result.error).toEqual(expect.any(String));
  });

  it('openSettings resuelve sin lanzar', async () => {
    await expect(service.openSettings()).resolves.toBeUndefined();
  });

  it('getLatestBodyWeightKg resuelve null', async () => {
    await expect(service.getLatestBodyWeightKg()).resolves.toBeNull();
  });
});
