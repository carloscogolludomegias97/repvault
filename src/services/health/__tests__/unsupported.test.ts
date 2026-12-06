import { UNSUPPORTED_HEALTH_ERROR, unsupportedHealthService } from '@/services/health/unsupported';
import type { HealthWorkoutPayload } from '@/services/health/types';

const payload: HealthWorkoutPayload = {
  sessionId: 's1',
  name: 'Pierna',
  startedAt: new Date('2026-01-01T10:00:00Z'),
  endedAt: new Date('2026-01-01T11:00:00Z'),
  durationSeconds: 3600,
  estimatedCaloriesKcal: 300,
};

describe('unsupportedHealthService', () => {
  it('se identifica como unsupported sin efectos', () => {
    expect(unsupportedHealthService.getPlatform()).toBe('unsupported');
  });

  it('isAvailable resuelve false', async () => {
    await expect(unsupportedHealthService.isAvailable()).resolves.toBe(false);
  });

  it('los estados de permiso resuelven unavailable', async () => {
    await expect(unsupportedHealthService.getPermissionStatus()).resolves.toBe('unavailable');
    await expect(unsupportedHealthService.requestPermissions()).resolves.toBe('unavailable');
  });

  it('saveWorkout resuelve success:false con mensaje legible', async () => {
    await expect(unsupportedHealthService.saveWorkout(payload)).resolves.toEqual({
      success: false,
      error: UNSUPPORTED_HEALTH_ERROR,
    });
    expect(UNSUPPORTED_HEALTH_ERROR).toEqual(expect.stringContaining('Salud'));
  });

  it('getLatestBodyWeightKg resuelve null', async () => {
    await expect(unsupportedHealthService.getLatestBodyWeightKg()).resolves.toBeNull();
  });

  it('openSettings es un no-op que resuelve', async () => {
    await expect(unsupportedHealthService.openSettings()).resolves.toBeUndefined();
  });

  it('todas las promesas se resuelven (nunca rechazan)', async () => {
    const results = await Promise.allSettled([
      unsupportedHealthService.isAvailable(),
      unsupportedHealthService.getPermissionStatus(),
      unsupportedHealthService.requestPermissions(),
      unsupportedHealthService.saveWorkout(payload),
      unsupportedHealthService.getLatestBodyWeightKg(),
      unsupportedHealthService.openSettings(),
    ]);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
  });
});
