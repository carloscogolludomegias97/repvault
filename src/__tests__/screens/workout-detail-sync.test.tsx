import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import WorkoutDetailScreen from '@/app/workout/[id]';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import { markSessionSynced, saveWorkoutSession } from '@/db/repositories/workoutRepository';
import { exercises, workoutSessions, workoutSets } from '@/db/schema';
import { setHealthServiceForTesting } from '@/services/health/registry';
import type { HealthPermissionStatus, HealthPlatform, HealthService } from '@/services/health/types';
import { useHealthStore } from '@/store/useHealthStore';

jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  return { db: createTestDb().db };
});

let mockSessionId = '';
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return {
    useRouter: () => ({ push: mockPush, navigate: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    useLocalSearchParams: () => ({ id: mockSessionId }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
    Stack: { Screen: () => null },
  };
});

type Fake = Record<keyof HealthService, jest.Mock>;

function makeFake(platform: HealthPlatform, status: HealthPermissionStatus): Fake {
  return {
    getPlatform: jest.fn(() => platform),
    isAvailable: jest.fn(async () => platform !== 'unsupported'),
    getPermissionStatus: jest.fn(async () => status),
    requestPermissions: jest.fn(async () => 'granted'),
    saveWorkout: jest.fn(async () => ({ success: true, externalId: 'ext' })),
    getLatestBodyWeightKg: jest.fn(async () => null),
    openSettings: jest.fn(async () => undefined),
  };
}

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

const seedSession = (): string => {
  const sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, db);
  const saved = saveWorkoutSession(
    {
      routineId: null,
      name: 'Pierna',
      startedAt: new Date('2026-12-01T10:00:00Z'),
      endedAt: new Date('2026-12-01T11:00:00Z'),
      notes: null,
      sets: [{ exerciseId: sentadilla.id, exerciseOrder: 0, setNumber: 1, weightKg: 100, reps: 5, rpe: null }],
    },
    db,
  );
  return saved.id;
};

const install = (fake: Fake) => setHealthServiceForTesting(fake as unknown as HealthService);

describe('WorkoutDetailScreen: fila de sincronización con Salud', () => {
  beforeEach(() => {
    mockPush.mockClear();
    db.delete(workoutSets).run();
    db.delete(workoutSessions).run();
    db.delete(exercises).run();
    useHealthStore.setState(INITIAL_HEALTH);
    mockSessionId = seedSession();
  });

  afterEach(() => {
    setHealthServiceForTesting(null);
    jest.clearAllMocks();
  });

  it('sesión pendiente con permiso: muestra "Pendiente de sincronizar" y Sincronizar, que pasa a "Sincronizado con Salud"', async () => {
    const fake = makeFake('apple_health', 'granted');
    install(fake);
    useHealthStore.setState({ platform: 'apple_health', permissionStatus: 'granted' });

    await render(<WorkoutDetailScreen />);

    expect(screen.getByText('Pendiente de sincronizar')).toBeTruthy();
    const button = screen.getByTestId('health-sync-button');
    expect(button).toHaveTextContent('Sincronizar');

    await fireEvent.press(button);

    expect(fake.saveWorkout).toHaveBeenCalledTimes(1);
    expect(fake.saveWorkout.mock.calls[0][0]).toMatchObject({ sessionId: mockSessionId, name: 'Pierna' });
    await waitFor(() => expect(screen.getByText('✓ Sincronizado con Salud')).toBeTruthy());
    expect(screen.queryByTestId('health-sync-button')).toBeNull();
  });

  it('una sincronización en segundo plano (lastSyncAt) actualiza la fila sin pulsar nada', async () => {
    install(makeFake('apple_health', 'granted'));
    useHealthStore.setState({ platform: 'apple_health', permissionStatus: 'granted' });

    await render(<WorkoutDetailScreen />);
    expect(screen.getByText('Pendiente de sincronizar')).toBeTruthy();

    // Auto-sync en segundo plano: marca la sesión y actualiza lastSyncAt.
    markSessionSynced(mockSessionId, db);
    await act(async () => {
      useHealthStore.setState({ lastSyncAt: Date.now() });
    });

    await waitFor(() => expect(screen.getByText('✓ Sincronizado con Salud')).toBeTruthy());
  });

  it('sin permiso: el botón dice "Conectar con Salud" y lleva al perfil', async () => {
    install(makeFake('health_connect', 'not_determined'));
    useHealthStore.setState({ platform: 'health_connect', permissionStatus: 'not_determined' });

    await render(<WorkoutDetailScreen />);

    const button = screen.getByTestId('health-sync-button');
    expect(button).toHaveTextContent('Conectar con Salud');

    await fireEvent.press(button);

    expect(mockPush).toHaveBeenCalledWith('/profile');
  });

  it('con Salud no disponible la fila no se muestra', async () => {
    install(makeFake('unsupported', 'unavailable'));
    useHealthStore.setState({ platform: 'unsupported', permissionStatus: 'unavailable' });

    await render(<WorkoutDetailScreen />);

    expect(screen.getByTestId('workout-detail')).toBeTruthy();
    expect(screen.queryByTestId('health-sync-status')).toBeNull();
  });
});
