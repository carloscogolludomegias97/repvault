/* eslint-disable import/first */
jest.mock('@kingstinct/react-native-healthkit', () => ({
  AuthorizationStatus: { notDetermined: 0, sharingDenied: 1, sharingAuthorized: 2 },
  WorkoutActivityType: { traditionalStrengthTraining: 50 },
  isHealthDataAvailableAsync: jest.fn(),
  authorizationStatusFor: jest.fn(),
  requestAuthorization: jest.fn(),
  saveWorkoutSample: jest.fn(),
  getMostRecentQuantitySample: jest.fn(),
}));

import * as hk from '@kingstinct/react-native-healthkit';

import { Linking } from 'react-native';

import { healthKitService } from '../healthkit.ios';
import {
  HEALTH_CALORIES_RECORD_SUFFIX,
  HEALTH_SESSION_METADATA_KEY,
  type HealthWorkoutPayload,
} from '../types';

const m = hk as unknown as Record<string, jest.Mock>;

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
  m.isHealthDataAvailableAsync.mockResolvedValue(true);
  m.authorizationStatusFor.mockReturnValue(2);
  m.requestAuthorization.mockResolvedValue(true);
  m.saveWorkoutSample.mockResolvedValue({ uuid: 'uuid-1' });
});

describe('healthKitService', () => {
  it('identifica la plataforma', () => {
    expect(healthKitService.getPlatform()).toBe('apple_health');
  });

  describe('disponibilidad', () => {
    it('refleja isHealthDataAvailableAsync', async () => {
      expect(await healthKitService.isAvailable()).toBe(true);
      m.isHealthDataAvailableAsync.mockResolvedValue(false);
      expect(await healthKitService.isAvailable()).toBe(false);
    });
    it('false si la librería lanza', async () => {
      m.isHealthDataAvailableAsync.mockRejectedValue(new Error('boom'));
      expect(await healthKitService.isAvailable()).toBe(false);
    });
  });

  describe('estado de permisos', () => {
    it.each([
      [2, 'granted'],
      [1, 'denied'],
      [0, 'not_determined'],
    ])('status %i -> %s', async (raw, expected) => {
      m.authorizationStatusFor.mockReturnValue(raw);
      expect(await healthKitService.getPermissionStatus()).toBe(expected);
      expect(m.authorizationStatusFor).toHaveBeenCalledWith('HKWorkoutTypeIdentifier');
    });
    it('unavailable si no hay Salud o la librería lanza', async () => {
      m.isHealthDataAvailableAsync.mockResolvedValue(false);
      expect(await healthKitService.getPermissionStatus()).toBe('unavailable');
      m.isHealthDataAvailableAsync.mockResolvedValue(true);
      m.authorizationStatusFor.mockImplementation(() => {
        throw new Error('boom');
      });
      expect(await healthKitService.getPermissionStatus()).toBe('unavailable');
    });
  });

  describe('requestPermissions', () => {
    it('pide escribir entrenamiento + energía activa y leer peso', async () => {
      expect(await healthKitService.requestPermissions()).toBe('granted');
      expect(m.requestAuthorization).toHaveBeenCalledWith({
        toShare: ['HKWorkoutTypeIdentifier', 'HKQuantityTypeIdentifierActiveEnergyBurned'],
        toRead: ['HKQuantityTypeIdentifierBodyMass'],
      });
    });
    it('denied si tras el diálogo sigue denegado o sin determinar', async () => {
      m.authorizationStatusFor.mockReturnValue(1);
      expect(await healthKitService.requestPermissions()).toBe('denied');
      m.authorizationStatusFor.mockReturnValue(0);
      expect(await healthKitService.requestPermissions()).toBe('denied');
    });
    it('unavailable sin Salud y sin lanzar si falla', async () => {
      m.requestAuthorization.mockRejectedValue(new Error('boom'));
      expect(await healthKitService.requestPermissions()).toBe('unavailable');
      m.isHealthDataAvailableAsync.mockResolvedValue(false);
      expect(await healthKitService.requestPermissions()).toBe('unavailable');
    });
  });

  describe('saveWorkout', () => {
    it('guarda fuerza tradicional con metadata de idempotencia y calorías', async () => {
      const p = payload();
      const result = await healthKitService.saveWorkout(p);
      expect(result).toEqual({ success: true, externalId: 'uuid-1' });
      const [type, quantities, start, end, totals, metadata] = m.saveWorkoutSample.mock.calls[0];
      expect(type).toBe(50);
      expect(start).toBe(p.startedAt);
      expect(end).toBe(p.endedAt);
      expect(totals).toEqual({ energyBurned: 250 });
      expect(quantities).toHaveLength(1);
      expect(quantities[0]).toMatchObject({
        quantityType: 'HKQuantityTypeIdentifierActiveEnergyBurned',
        quantity: 250,
        unit: 'kcal',
      });
      expect(metadata).toMatchObject({
        HKMetadataKeySyncIdentifier: 'sess-1',
        HKMetadataKeySyncVersion: expect.any(Number),
        [HEALTH_SESSION_METADATA_KEY]: 'sess-1',
      });
      // La muestra de energía es otro objeto: SyncIdentifier propio (no el del workout).
      expect(quantities[0].metadata).toMatchObject({
        HKMetadataKeySyncIdentifier: `sess-1${HEALTH_CALORIES_RECORD_SUFFIX}`,
        HKMetadataKeySyncVersion: expect.any(Number),
        [HEALTH_SESSION_METADATA_KEY]: 'sess-1',
      });
      expect(typeof quantities[0].metadata.HKMetadataKeySyncVersion).toBe('number');
    });

    it('la SyncVersion crece en cada intento y workout y energía comparten versión', async () => {
      await healthKitService.saveWorkout(payload());
      await healthKitService.saveWorkout(payload());
      const [a, b] = m.saveWorkoutSample.mock.calls;
      expect(a[5].HKMetadataKeySyncVersion).toBe(a[1][0].metadata.HKMetadataKeySyncVersion);
      expect(b[5].HKMetadataKeySyncVersion).toBeGreaterThan(a[5].HKMetadataKeySyncVersion);
    });

    it.each([undefined, 0, -5, NaN])('no escribe energía si kcal = %s', async (kcal) => {
      const result = await healthKitService.saveWorkout(payload({ estimatedCaloriesKcal: kcal }));
      expect(result.success).toBe(true);
      const [, quantities, , , totals] = m.saveWorkoutSample.mock.calls[0];
      expect(quantities).toEqual([]);
      expect(totals).toBeUndefined();
    });

    it('error sin permiso de escritura: no guarda', async () => {
      m.authorizationStatusFor.mockReturnValue(1);
      const result = await healthKitService.saveWorkout(payload());
      expect(result.success).toBe(false);
      expect(result.error).toEqual(expect.any(String));
      expect(m.saveWorkoutSample).not.toHaveBeenCalled();
    });

    it('error de la librería -> success:false sin lanzar', async () => {
      m.saveWorkoutSample.mockRejectedValue(new Error('boom'));
      const result = await healthKitService.saveWorkout(payload());
      expect(result).toEqual({ success: false, error: expect.any(String) });
    });
  });

  describe('getLatestBodyWeightKg', () => {
    it('devuelve el peso en kg', async () => {
      m.getMostRecentQuantitySample.mockResolvedValue({ quantity: 62.5 });
      expect(await healthKitService.getLatestBodyWeightKg()).toBe(62.5);
      expect(m.getMostRecentQuantitySample).toHaveBeenCalledWith('HKQuantityTypeIdentifierBodyMass', 'kg');
    });
    it('null sin muestras o con error', async () => {
      m.getMostRecentQuantitySample.mockResolvedValue(undefined);
      expect(await healthKitService.getLatestBodyWeightKg()).toBeNull();
      m.getMostRecentQuantitySample.mockRejectedValue(new Error('boom'));
      expect(await healthKitService.getLatestBodyWeightKg()).toBeNull();
    });
  });

  describe('openSettings', () => {
    afterEach(() => jest.restoreAllMocks());

    it('abre la app Salud', async () => {
      const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
      const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
      await expect(healthKitService.openSettings()).resolves.toBeUndefined();
      expect(openURL).toHaveBeenCalledWith('x-apple-health://');
      expect(openSettings).not.toHaveBeenCalled();
    });
    it('si no se puede abrir Salud, cae a los Ajustes de la app', async () => {
      jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no'));
      const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
      await expect(healthKitService.openSettings()).resolves.toBeUndefined();
      expect(openSettings).toHaveBeenCalledTimes(1);
    });
    it('no lanza si ambos fallan', async () => {
      jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no'));
      jest.spyOn(Linking, 'openSettings').mockRejectedValue(new Error('no'));
      await expect(healthKitService.openSettings()).resolves.toBeUndefined();
    });
  });
});
