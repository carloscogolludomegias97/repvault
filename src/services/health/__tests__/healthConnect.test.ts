/* eslint-disable import/first */
jest.mock('react-native-health-connect', () => ({
  SdkAvailabilityStatus: { SDK_UNAVAILABLE: 1, SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2, SDK_AVAILABLE: 3 },
  ExerciseType: { STRENGTH_TRAINING: 70 },
  getSdkStatus: jest.fn(),
  initialize: jest.fn(),
  getGrantedPermissions: jest.fn(),
  requestPermission: jest.fn(),
  insertRecords: jest.fn(),
  openHealthConnectSettings: jest.fn(),
  readRecords: jest.fn(),
}));

import * as hc from 'react-native-health-connect';

import { healthConnectService, resetHealthConnectForTesting } from '../healthConnect.android';
import { type HealthWorkoutPayload } from '../types';

const m = hc as unknown as Record<string, jest.Mock>;

const WRITE_EXERCISE = { accessType: 'write', recordType: 'ExerciseSession' };
const READ_EXERCISE = { accessType: 'read', recordType: 'ExerciseSession' };
const WRITE_KCAL = { accessType: 'write', recordType: 'TotalCaloriesBurned' };
const READ_WEIGHT = { accessType: 'read', recordType: 'Weight' };

const payload = (over: Partial<HealthWorkoutPayload> = {}): HealthWorkoutPayload => ({
  sessionId: 'sess-1',
  name: 'Pierna',
  startedAt: new Date('2026-01-01T10:00:00Z'),
  endedAt: new Date('2026-01-01T11:00:00Z'),
  durationSeconds: 3600,
  estimatedCaloriesKcal: 250,
  ...over,
});

beforeEach(() => {
  jest.resetAllMocks();
  resetHealthConnectForTesting();
  m.getSdkStatus.mockResolvedValue(3);
  m.initialize.mockResolvedValue(true);
  m.getGrantedPermissions.mockResolvedValue([WRITE_EXERCISE, READ_EXERCISE, WRITE_KCAL, READ_WEIGHT]);
  m.requestPermission.mockResolvedValue([WRITE_EXERCISE, READ_EXERCISE, WRITE_KCAL, READ_WEIGHT]);
  m.insertRecords.mockResolvedValue(['rec-1', 'rec-2']);
});

describe('healthConnectService', () => {
  it('identifica la plataforma', () => {
    expect(healthConnectService.getPlatform()).toBe('health_connect');
  });

  describe('disponibilidad', () => {
    it('disponible e inicializa una sola vez', async () => {
      expect(await healthConnectService.isAvailable()).toBe(true);
      expect(await healthConnectService.isAvailable()).toBe(true);
      expect(m.initialize).toHaveBeenCalledTimes(1);
    });
    it('false si el SDK no está disponible', async () => {
      m.getSdkStatus.mockResolvedValue(1);
      expect(await healthConnectService.isAvailable()).toBe(false);
      expect(m.initialize).not.toHaveBeenCalled();
    });
    it('false si la librería lanza, y se puede reintentar', async () => {
      m.getSdkStatus.mockRejectedValueOnce(new Error('boom'));
      expect(await healthConnectService.isAvailable()).toBe(false);
      expect(await healthConnectService.isAvailable()).toBe(true);
    });
  });

  describe('estado de permisos', () => {
    it('granted si WRITE_EXERCISE concedido', async () => {
      expect(await healthConnectService.getPermissionStatus()).toBe('granted');
    });
    it('not_determined si falta WRITE_EXERCISE (solo lectura no basta)', async () => {
      m.getGrantedPermissions.mockResolvedValue([READ_EXERCISE, READ_WEIGHT]);
      expect(await healthConnectService.getPermissionStatus()).toBe('not_determined');
    });
    it('unavailable sin SDK o si lanza', async () => {
      m.getGrantedPermissions.mockRejectedValue(new Error('boom'));
      expect(await healthConnectService.getPermissionStatus()).toBe('unavailable');
      resetHealthConnectForTesting();
      m.getSdkStatus.mockResolvedValue(1);
      expect(await healthConnectService.getPermissionStatus()).toBe('unavailable');
    });
  });

  describe('requestPermissions', () => {
    it('solicita los 4 permisos y devuelve granted', async () => {
      expect(await healthConnectService.requestPermissions()).toBe('granted');
      expect(m.requestPermission).toHaveBeenCalledWith(
        expect.arrayContaining([WRITE_EXERCISE, READ_EXERCISE, WRITE_KCAL, READ_WEIGHT]),
      );
      expect(m.requestPermission.mock.calls[0][0]).toHaveLength(4);
    });
    it('denied si WRITE_EXERCISE no se concede', async () => {
      m.requestPermission.mockResolvedValue([READ_WEIGHT]);
      expect(await healthConnectService.requestPermissions()).toBe('denied');
      m.requestPermission.mockResolvedValue([]);
      expect(await healthConnectService.requestPermissions()).toBe('denied');
    });
    it('unavailable sin lanzar si falla', async () => {
      m.requestPermission.mockRejectedValue(new Error('boom'));
      expect(await healthConnectService.requestPermissions()).toBe('unavailable');
    });
  });

  describe('openSettings', () => {
    it('abre los ajustes de Health Connect', async () => {
      await expect(healthConnectService.openSettings()).resolves.toBeUndefined();
      expect(m.openHealthConnectSettings).toHaveBeenCalledTimes(1);
    });
    it('no lanza si la librería falla', async () => {
      m.openHealthConnectSettings.mockImplementation(() => {
        throw new Error('boom');
      });
      await expect(healthConnectService.openSettings()).resolves.toBeUndefined();
    });
  });

  describe('saveWorkout', () => {
    it('inserta ExerciseSession STRENGTH_TRAINING + TotalCaloriesBurned con clientRecordId', async () => {
      const result = await healthConnectService.saveWorkout(payload());
      expect(result).toEqual({ success: true, externalId: 'rec-1' });
      const records = m.insertRecords.mock.calls[0][0];
      expect(records).toHaveLength(2);
      expect(records[0]).toEqual({
        recordType: 'ExerciseSession',
        exerciseType: 70,
        title: 'Pierna',
        startTime: '2026-01-01T10:00:00.000Z',
        endTime: '2026-01-01T11:00:00.000Z',
        metadata: { clientRecordId: 'sess-1', clientRecordVersion: expect.any(Number) },
      });
      expect(records[1]).toEqual({
        recordType: 'TotalCaloriesBurned',
        energy: { value: 250, unit: 'kilocalories' },
        startTime: '2026-01-01T10:00:00.000Z',
        endTime: '2026-01-01T11:00:00.000Z',
        metadata: { clientRecordId: 'sess-1:total_kcal', clientRecordVersion: expect.any(Number) },
      });
    });

    it('la clientRecordVersion crece en cada intento (sesión y calorías comparten versión)', async () => {
      await healthConnectService.saveWorkout(payload());
      await healthConnectService.saveWorkout(payload());
      const [first, second] = m.insertRecords.mock.calls.map(([r]) => r);
      expect(first[0].metadata.clientRecordVersion).toBe(first[1].metadata.clientRecordVersion);
      expect(second[0].metadata.clientRecordVersion).toBeGreaterThan(first[0].metadata.clientRecordVersion);
    });

    it.each([undefined, 0, -1, NaN])('no escribe calorías si kcal = %s', async (kcal) => {
      await healthConnectService.saveWorkout(payload({ estimatedCaloriesKcal: kcal }));
      const records = m.insertRecords.mock.calls[0][0];
      expect(records).toHaveLength(1);
      expect(records[0].recordType).toBe('ExerciseSession');
    });

    it('omite calorías si no hay permiso de escritura de calorías', async () => {
      m.getGrantedPermissions.mockResolvedValue([WRITE_EXERCISE]);
      const result = await healthConnectService.saveWorkout(payload());
      expect(result.success).toBe(true);
      expect(m.insertRecords.mock.calls[0][0]).toHaveLength(1);
    });

    it('sin permiso de escritura: error y no inserta', async () => {
      m.getGrantedPermissions.mockResolvedValue([READ_WEIGHT]);
      const result = await healthConnectService.saveWorkout(payload());
      expect(result).toEqual({ success: false, error: expect.any(String) });
      expect(m.insertRecords).not.toHaveBeenCalled();
    });

    it('SDK no disponible: error', async () => {
      m.getSdkStatus.mockResolvedValue(1);
      expect((await healthConnectService.saveWorkout(payload())).success).toBe(false);
    });

    it('error de la librería -> success:false sin lanzar', async () => {
      m.insertRecords.mockRejectedValue(new Error('boom'));
      expect(await healthConnectService.saveWorkout(payload())).toEqual({
        success: false,
        error: expect.any(String),
      });
    });
  });

  describe('getLatestBodyWeightKg', () => {
    it('lee el último registro Weight en kg', async () => {
      m.readRecords.mockResolvedValue({ records: [{ weight: { inKilograms: 60.2 } }] });
      expect(await healthConnectService.getLatestBodyWeightKg()).toBe(60.2);
      expect(m.readRecords).toHaveBeenCalledWith(
        'Weight',
        expect.objectContaining({ ascendingOrder: false, pageSize: 1 }),
      );
    });
    it('null sin registros o con error', async () => {
      m.readRecords.mockResolvedValue({ records: [] });
      expect(await healthConnectService.getLatestBodyWeightKg()).toBeNull();
      m.readRecords.mockRejectedValue(new Error('boom'));
      expect(await healthConnectService.getLatestBodyWeightKg()).toBeNull();
    });
  });
});
