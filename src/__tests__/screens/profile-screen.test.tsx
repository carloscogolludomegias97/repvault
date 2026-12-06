import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import PerfilScreen from '@/app/(tabs)/profile';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import { saveWorkoutSession } from '@/db/repositories/workoutRepository';
import { exercises, workoutSessions, workoutSets } from '@/db/schema';
import { setHealthServiceForTesting } from '@/services/health/registry';
import type { HealthPermissionStatus, HealthPlatform, HealthService } from '@/services/health/types';
import { useHealthStore } from '@/store/useHealthStore';

// BD en memoria para el `db` por defecto de repositorios y del store de salud.
jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  return { db: createTestDb().db };
});

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return {
    useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '9.8.7' } },
}));

type Fake = Record<keyof HealthService, jest.Mock>;

function makeFake(opts: {
  platform: HealthPlatform;
  available?: boolean;
  status?: HealthPermissionStatus;
  weightKg?: number | null;
}): Fake {
  const available = opts.available ?? opts.platform !== 'unsupported';
  return {
    getPlatform: jest.fn(() => opts.platform),
    isAvailable: jest.fn(async () => available),
    getPermissionStatus: jest.fn(async () => opts.status ?? 'not_determined'),
    requestPermissions: jest.fn(async () => 'granted'),
    saveWorkout: jest.fn(async () => ({ success: true, externalId: 'ext' })),
    getLatestBodyWeightKg: jest.fn(async () => opts.weightKg ?? null),
    openSettings: jest.fn(async () => undefined),
  };
}

const install = (fake: Fake) => setHealthServiceForTesting(fake as unknown as HealthService);

const INITIAL_HEALTH = {
  autoSyncEnabled: true,
  lastSyncAt: null,
  latestWeightKg: null,
  platform: 'unsupported' as HealthPlatform,
  permissionStatus: 'not_determined' as HealthPermissionStatus,
  unsyncedCount: 0,
  isSyncing: false,
  error: null,
};

const HOUR = 3_600_000;
const START = Date.parse('2026-12-01T10:00:00Z');

/** Sesión terminada con una serie completada de `weightKg × reps`. */
function seedSession(name: string, startedAtMs: number, sets: [number, number][], exerciseId: string) {
  return saveWorkoutSession(
    {
      routineId: null,
      name,
      startedAt: new Date(startedAtMs),
      endedAt: new Date(startedAtMs + HOUR),
      notes: null,
      sets: sets.map(([weightKg, reps], i) => ({
        exerciseId,
        exerciseOrder: 0,
        setNumber: i + 1,
        weightKg,
        reps,
        rpe: null,
      })),
    },
    db,
  );
}

describe('PerfilScreen (Fase 4 Salud)', () => {
  let sentadilla: string;

  beforeEach(() => {
    db.delete(workoutSets).run();
    db.delete(workoutSessions).run();
    db.delete(exercises).run();
    sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, db).id;
    createExercise({ name: 'Press banca', muscleGroup: 'chest' }, db);
    createExercise({ name: 'Remo', muscleGroup: 'back' }, db);
    useHealthStore.setState(INITIAL_HEALTH);
  });

  afterEach(() => {
    setHealthServiceForTesting(null);
    jest.clearAllMocks();
  });

  describe('estado de la conexión', () => {
    it('plataforma no disponible: "Salud no disponible", sin botón de conectar; las estadísticas siguen', async () => {
      install(makeFake({ platform: 'unsupported' }));
      seedSession('Pierna', START, [[100, 5]], sentadilla);

      await render(<PerfilScreen />);

      expect(screen.getByText('Salud no disponible')).toBeTruthy();
      expect(screen.queryByTestId('health-connect-button')).toBeNull();
      expect(screen.queryByTestId('health-status')).toBeNull();
      await waitFor(() => expect(useHealthStore.getState().platform).toBe('unsupported'));
      expect(screen.getByTestId('stat-total-workouts')).toHaveTextContent(/^1$/);
    });

    it('Apple Salud sin determinar: botón Conectar → pide permisos y pasa a Conectado', async () => {
      const fake = makeFake({ platform: 'apple_health', status: 'not_determined' });
      install(fake);

      await render(<PerfilScreen />);

      expect(screen.getByText('Apple Salud')).toBeTruthy();
      await waitFor(() => expect(screen.getByText('Sin conectar')).toBeTruthy());
      const button = screen.getByTestId('health-connect-button');

      await fireEvent.press(button);

      expect(fake.requestPermissions).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.getByTestId('health-status')).toHaveTextContent('Conectado'));
      expect(screen.queryByTestId('health-connect-button')).toBeNull();
    });

    it('en Android muestra el título de Google Health Connect', async () => {
      install(makeFake({ platform: 'health_connect', status: 'not_determined' }));

      await render(<PerfilScreen />);

      expect(screen.getByText('Google Health Connect')).toBeTruthy();
      expect(screen.queryByText('Apple Salud')).toBeNull();
    });

    it('Health Connect no disponible (no instalado / requiere actualización): sugiere instalarlo, sin Conectar', async () => {
      install(makeFake({ platform: 'health_connect', available: false }));

      await render(<PerfilScreen />);

      await waitFor(() => expect(screen.getByText('No disponible')).toBeTruthy());
      expect(screen.getByTestId('health-unavailable-help')).toHaveTextContent(/Health Connect desde Google Play/);
      expect(screen.queryByTestId('health-connect-button')).toBeNull();
    });

    it('iOS denegado: oculta Conectar y muestra Abrir ajustes con la ayuda', async () => {
      const fake = makeFake({ platform: 'apple_health', status: 'denied' });
      install(fake);

      await render(<PerfilScreen />);

      await waitFor(() => expect(screen.getByText('Permiso denegado')).toBeTruthy());
      expect(screen.getByTestId('health-denied-help')).toBeTruthy();
      expect(screen.queryByTestId('health-connect-button')).toBeNull();

      await fireEvent.press(screen.getByTestId('health-open-settings-button'));
      expect(fake.openSettings).toHaveBeenCalledTimes(1);
    });

    it('Android denegado: mantiene Conectar y muestra Abrir ajustes', async () => {
      const fake = makeFake({ platform: 'health_connect', status: 'denied' });
      install(fake);

      await render(<PerfilScreen />);

      await waitFor(() => expect(screen.getByText('Permiso denegado')).toBeTruthy());
      expect(screen.getByTestId('health-connect-button')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('health-open-settings-button'));
      expect(fake.openSettings).toHaveBeenCalledTimes(1);
    });
  });

  describe('sincronización pendiente', () => {
    it('concedido con pendientes: muestra el aviso con el número y "Sincronizar ahora" lo sincroniza', async () => {
      const fake = makeFake({ platform: 'apple_health', status: 'granted' });
      install(fake);
      seedSession('Pierna', START, [[100, 5]], sentadilla);
      seedSession('Espalda', START + 2 * HOUR, [[60, 10]], sentadilla);

      await render(<PerfilScreen />);

      expect(await screen.findByText('2 sesiones pendientes de sincronizar')).toBeTruthy();

      await fireEvent.press(screen.getByTestId('health-sync-all-button'));

      expect(fake.saveWorkout).toHaveBeenCalledTimes(2);
      await waitFor(() => expect(screen.queryByText('2 sesiones pendientes de sincronizar')).toBeNull());
      expect(screen.queryByTestId('health-sync-all-button')).toBeNull();
      expect(screen.getByTestId('health-sync-result')).toHaveTextContent('2 sesión(es) sincronizada(s)');
      expect(useHealthStore.getState().unsyncedCount).toBe(0);
    });

    it('sin permiso no muestra el aviso aunque haya pendientes', async () => {
      install(makeFake({ platform: 'apple_health', status: 'not_determined' }));
      seedSession('Pierna', START, [[100, 5]], sentadilla);

      await render(<PerfilScreen />);

      await waitFor(() => expect(screen.getByText('Sin conectar')).toBeTruthy());
      expect(screen.queryByTestId('health-pending-banner')).toBeNull();
    });
  });

  describe('interruptor de sincronización automática', () => {
    it('se desactiva si no hay permiso y alterna el flag cuando está concedido', async () => {
      install(makeFake({ platform: 'apple_health', status: 'granted' }));
      useHealthStore.setState({ autoSyncEnabled: true });

      await render(<PerfilScreen />);

      const sw = screen.getByTestId('health-autosync-switch');
      await waitFor(() => expect(screen.getByTestId('health-autosync-switch').props.disabled).toBeFalsy());
      expect(sw.props.value).toBe(true);

      await fireEvent(sw, 'valueChange', false);
      expect(useHealthStore.getState().autoSyncEnabled).toBe(false);
    });

    it('sin permiso el interruptor está deshabilitado', async () => {
      install(makeFake({ platform: 'apple_health', status: 'not_determined' }));

      await render(<PerfilScreen />);

      await waitFor(() => expect(screen.getByText('Sin conectar')).toBeTruthy());
      expect(screen.getByTestId('health-autosync-switch').props.disabled).toBe(true);
    });
  });

  describe('estadísticas', () => {
    it('muestra entrenamientos, volumen (solo series completadas de sesiones terminadas) y ejercicios de la biblioteca', async () => {
      install(makeFake({ platform: 'unsupported' }));
      seedSession('Pierna', START, [[100, 5], [80, 8]], sentadilla); // 500 + 640
      seedSession('Espalda', START + 2 * HOUR, [[60, 10]], sentadilla); // 600
      // Sesión en curso: no cuenta.
      db.insert(workoutSessions)
        .values({ id: 'curso', name: 'En curso', startedAt: new Date(START + 4 * HOUR), endedAt: null })
        .run();

      await render(<PerfilScreen />);

      expect(screen.getByTestId('stat-total-workouts')).toHaveTextContent(/^2$/);
      expect(screen.getByTestId('stat-total-volume')).toHaveTextContent('1740 kg');
      expect(screen.getByTestId('stat-total-exercises')).toHaveTextContent(/^3$/);
    });

    it('muestra el peso corporal solo si la plataforma lo ha devuelto', async () => {
      install(makeFake({ platform: 'apple_health', status: 'granted', weightKg: 80.5 }));

      await render(<PerfilScreen />);

      await waitFor(() => expect(screen.getByTestId('stat-body-weight')).toHaveTextContent('80,5 kg'));
    });

    it('sin peso disponible no muestra la tarjeta de peso', async () => {
      install(makeFake({ platform: 'apple_health', status: 'granted', weightKg: null }));

      await render(<PerfilScreen />);

      await waitFor(() => expect(screen.getByTestId('health-status')).toHaveTextContent('Conectado'));
      expect(screen.queryByTestId('stat-body-weight')).toBeNull();
    });
  });

  describe('acerca de', () => {
    it('muestra la versión de la app y el texto offline-first', async () => {
      install(makeFake({ platform: 'unsupported' }));

      await render(<PerfilScreen />);

      expect(screen.getByTestId('profile-version')).toHaveTextContent('Versión 9.8.7');
      expect(screen.getByText(/offline-first/)).toBeTruthy();
    });
  });
});
