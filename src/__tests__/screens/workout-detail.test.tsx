import { render, screen } from '@testing-library/react-native';

import WorkoutDetailScreen from '@/app/workout/[id]';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import { saveWorkoutSession } from '@/db/repositories/workoutRepository';
import { exercises, workoutSessions, workoutSets } from '@/db/schema';

// BD en memoria para los repositorios usados por la pantalla.
jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  return { db: createTestDb().db };
});

let mockSessionId = '';
jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return {
    useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    useLocalSearchParams: () => ({ id: mockSessionId }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
    Stack: { Screen: () => null },
  };
});

describe('WorkoutDetailScreen (detalle de sesión)', () => {
  beforeEach(() => {
    db.delete(workoutSets).run();
    db.delete(workoutSessions).run();
    db.delete(exercises).run();

    const sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, db);
    mockSessionId = saveWorkoutSession(
      {
        routineId: null,
        name: 'Pierna',
        startedAt: new Date('2026-12-01T10:00:00Z'),
        endedAt: new Date('2026-12-01T11:00:00Z'),
        notes: 'Buena técnica',
        sets: [{ exerciseId: sentadilla.id, exerciseOrder: 0, setNumber: 1, weightKg: 100, reps: 5, rpe: null }],
      },
      db,
    ).id;
  });

  it('muestra el detalle de una sesión guardada: nombre, notas, volumen y serie', async () => {
    await render(<WorkoutDetailScreen />);

    expect(screen.getByTestId('workout-detail')).toBeTruthy();
    expect(screen.getByText('Pierna')).toBeTruthy();
    expect(screen.getByTestId('workout-detail-notes')).toHaveTextContent('Buena técnica');
    expect(screen.getByTestId('workout-detail-volume')).toHaveTextContent('500 kg');
    expect(screen.getByText('Sentadilla')).toBeTruthy();
    expect(screen.getByText('100 kg × 5')).toBeTruthy();
  });

  it('no muestra indicador ni botón de sincronización con Salud', async () => {
    await render(<WorkoutDetailScreen />);

    expect(screen.queryByTestId('health-sync-badge')).toBeNull();
    expect(screen.queryByTestId('health-sync-button')).toBeNull();
    expect(screen.queryByText(/Salud|Sincronizar|Sincronizado/)).toBeNull();
    expect(screen.getByTestId('delete-session-button')).toBeTruthy();
  });

  it('muestra el estado de no encontrada si el id no existe', async () => {
    mockSessionId = 'no-existe';
    await render(<WorkoutDetailScreen />);

    expect(screen.getByTestId('workout-not-found')).toBeTruthy();
  });
});
