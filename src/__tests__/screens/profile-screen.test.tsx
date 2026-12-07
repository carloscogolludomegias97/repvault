import { render, screen } from '@testing-library/react-native';

import PerfilScreen from '@/app/(tabs)/profile';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import { saveWorkoutSession } from '@/db/repositories/workoutRepository';
import { exercises, workoutSessions, workoutSets } from '@/db/schema';

// BD en memoria para el `db` por defecto de repositorios .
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

describe('PerfilScreen', () => {
  let sentadilla: string;

  beforeEach(() => {
    db.delete(workoutSets).run();
    db.delete(workoutSessions).run();
    db.delete(exercises).run();
    sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, db).id;
    createExercise({ name: 'Press banca', muscleGroup: 'chest' }, db);
    createExercise({ name: 'Remo', muscleGroup: 'back' }, db);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('estadísticas', () => {
    it('muestra entrenamientos, volumen (solo series completadas de sesiones terminadas) y ejercicios de la biblioteca', async () => {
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

    it('sin sesiones muestra ceros', async () => {
      await render(<PerfilScreen />);

      expect(screen.getByTestId('stat-total-workouts')).toHaveTextContent(/^0$/);
      expect(screen.getByTestId('stat-total-volume')).toHaveTextContent('0 kg');
    });
  });

  describe('secciones', () => {
    it('muestra apariencia, copia de seguridad y acerca de', async () => {
      await render(<PerfilScreen />);

      expect(screen.getByTestId('profile-stats')).toBeTruthy();
      expect(screen.getByTestId('profile-appearance')).toBeTruthy();
      expect(screen.getByTestId('profile-backup')).toBeTruthy();
      expect(screen.getByTestId('backup-export-button')).toBeTruthy();
      expect(screen.getByTestId('profile-about')).toBeTruthy();
    });

    it('no renderiza tarjeta de salud, banner de sincronización ni peso corporal (v1.0 sin HealthKit/Health Connect)', async () => {
      await render(<PerfilScreen />);

      for (const testID of [
        'health-card',
        'health-status',
        'health-unavailable-help',
        'health-denied-help',
        'health-open-settings-button',
        'health-connect-button',
        'health-autosync-switch',
        'health-last-sync',
        'health-pending-banner',
        'health-sync-result',
        'health-sync-error',
        'health-sync-all-button',
        'stat-body-weight',
      ]) {
        expect(screen.queryByTestId(testID)).toBeNull();
      }
      expect(screen.queryByText(/Salud/)).toBeNull();
      expect(screen.queryByText(/Peso corporal/)).toBeNull();
    });
  });

  describe('acerca de', () => {
    it('muestra la versión de la app y el texto offline-first', async () => {

      await render(<PerfilScreen />);

      expect(screen.getByTestId('profile-version')).toHaveTextContent('Versión 9.8.7');
      expect(screen.getByText(/offline-first/)).toBeTruthy();
    });
  });
});
