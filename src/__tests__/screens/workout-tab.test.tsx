import { fireEvent, render, screen } from '@testing-library/react-native';

import EntrenarScreen from '@/app/(tabs)/workout';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import { saveWorkoutSession } from '@/db/repositories/workoutRepository';
import { workoutSessions, workoutSets } from '@/db/schema';
import { useWorkoutStore } from '@/store/useWorkoutStore';

// BD real en memoria (mismas migraciones) para repositorios y store por defecto.
jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  return { db: createTestDb().db };
});

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return {
    useRouter: () => ({ push: mockPush, navigate: mockNavigate, replace: mockReplace, back: mockBack }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});

const resetStore = () => {
  useWorkoutStore.getState().discardSession();
  useWorkoutStore.setState({
    error: null,
    isSaving: false,
    restEndsAt: null,
    isRestTimerRunning: false,
    restTimerSeconds: 0,
  });
};

const DAY = 86_400_000;

function seedHistorySession(name: string, daysAgo: number) {
  const exercise = createExercise({ name: `Ejercicio ${name}`, muscleGroup: 'legs' }, db);
  const startedAt = new Date(Date.now() - daysAgo * DAY);
  return saveWorkoutSession(
    {
      routineId: null,
      name,
      startedAt,
      endedAt: new Date(startedAt.getTime() + 3_600_000),
      notes: null,
      sets: [{ exerciseId: exercise.id, exerciseOrder: 0, setNumber: 1, weightKg: 50, reps: 10, rpe: null }],
    },
    db,
  );
}

describe('EntrenarScreen (pestaña Entrenar)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockNavigate.mockClear();
    mockReplace.mockClear();
    resetStore();
    db.delete(workoutSets).run();
    db.delete(workoutSessions).run();
  });

  it('muestra el botón de inicio y el estado vacío del historial', async () => {
    await render(<EntrenarScreen />);

    expect(screen.getByTestId('start-workout-button')).toBeOnTheScreen();
    expect(screen.queryByTestId('resume-workout-button')).toBeNull();
    expect(screen.getByTestId('workout-history-empty')).toBeOnTheScreen();
    expect(screen.getByText('Aún no hay entrenamientos')).toBeOnTheScreen();
  });

  it('muestra los entrenamientos del historial y navega al detalle al pulsar uno', async () => {
    const older = seedHistorySession('Espalda', 3);
    const recent = seedHistorySession('Pierna', 1);

    await render(<EntrenarScreen />);

    expect(screen.queryByTestId('workout-history-empty')).toBeNull();
    expect(screen.getByTestId(`workout-history-item-${recent.id}`)).toBeOnTheScreen();
    expect(screen.getByTestId(`workout-history-item-${older.id}`)).toBeOnTheScreen();
    expect(screen.getByText('Pierna')).toBeOnTheScreen();
    expect(screen.getAllByText('1 ejercicio · 1 serie')).toHaveLength(2);

    await fireEvent.press(screen.getByTestId(`workout-history-item-${recent.id}`));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/workout/[id]', params: { id: recent.id } });
  });

  it('el botón de inicio crea la sesión y abre el entrenamiento activo', async () => {
    await render(<EntrenarScreen />);

    await fireEvent.press(screen.getByTestId('start-workout-button'));

    const session = useWorkoutStore.getState().activeSession;
    expect(session).not.toBeNull();
    expect(session?.name).toBe('Entrenamiento libre');
    expect(mockNavigate).toHaveBeenCalledWith('/workout/active');
  });

  it('con una sesión activa muestra "Continuar" en lugar de "Iniciar" y navega al entrenamiento', async () => {
    useWorkoutStore.getState().startSession('Pierna');

    await render(<EntrenarScreen />);

    expect(screen.queryByTestId('start-workout-button')).toBeNull();
    expect(screen.getByTestId('resume-workout-button')).toBeOnTheScreen();
    expect(screen.getByText('Continuar entrenamiento en curso')).toBeOnTheScreen();
    expect(screen.getByTestId('resume-elapsed')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('resume-workout-button'));

    expect(mockNavigate).toHaveBeenCalledWith('/workout/active');
  });
});
