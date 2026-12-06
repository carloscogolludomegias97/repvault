import { getHealthService, healthService, setHealthServiceForTesting } from '@/services/health';
import type { HealthService } from '@/services/health/types';
import { UNSUPPORTED_HEALTH_ERROR, unsupportedHealthService } from '@/services/health/unsupported';

afterEach(() => setHealthServiceForTesting(null));

describe('unsupportedHealthService', () => {
  it('nunca lanza y responde como no disponible', async () => {
    expect(unsupportedHealthService.getPlatform()).toBe('unsupported');
    await expect(unsupportedHealthService.isAvailable()).resolves.toBe(false);
    await expect(unsupportedHealthService.getPermissionStatus()).resolves.toBe('unavailable');
    await expect(unsupportedHealthService.requestPermissions()).resolves.toBe('unavailable');
    await expect(unsupportedHealthService.getLatestBodyWeightKg()).resolves.toBeNull();
    await expect(
      unsupportedHealthService.saveWorkout({
        sessionId: 's1',
        name: 'x',
        startedAt: new Date(0),
        endedAt: new Date(1000),
        durationSeconds: 1,
      }),
    ).resolves.toEqual({ success: false, error: UNSUPPORTED_HEALTH_ERROR });
  });
});

describe('registry', () => {
  it('en Jest el servicio de plataforma es el nulo (jest.setup.js)', () => {
    expect(healthService).toBe(unsupportedHealthService);
    expect(getHealthService()).toBe(unsupportedHealthService);
  });

  it('permite sustituir y restaurar el servicio', () => {
    const fake: HealthService = { ...unsupportedHealthService, getPlatform: () => 'apple_health' };
    setHealthServiceForTesting(fake);
    expect(getHealthService().getPlatform()).toBe('apple_health');
    setHealthServiceForTesting(null);
    expect(getHealthService()).toBe(unsupportedHealthService);
  });
});
