import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import RoutineDetailScreen from '@/app/routine/[id]';
import { db } from '@/db/client';
import { getRoutineById } from '@/db/repositories/routineRepository';
import { exercises, routineExercises, routines, workoutSessions, workoutSets } from '@/db/schema';
import { seedIfEmpty, seedRoutinesIfEmpty } from '@/db/seed';
import { useWorkoutStore } from '@/store/useWorkoutStore';

jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  return { db: createTestDb().db };
});

let mockRoutineId = '';
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), replace: mockReplace, back: jest.fn() }),
  useLocalSearchParams: () => ({ id: mockRoutineId }),
  // No-op a propósito: el primer render no debe depender del efecto de foco.
  useFocusEffect: () => {},
  Stack: { Screen: () => null },
}));

describe('RoutineDetailScreen', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    mockReplace.mockClear();
    db.delete(workoutSets).run();
    db.delete(workoutSessions).run();
    db.delete(routineExercises).run();
    db.delete(routines).run();
    db.delete(exercises).run();
    seedIfEmpty(db);
    seedRoutinesIfEmpty(db);
    useWorkoutStore.getState().discardSession();
    mockRoutineId = db.select().from(routines).all()[0]!.id;
  });

  it('muestra la rutina en el primer render (sin "Rutina no encontrada" transitorio)', async () => {
    await render(<RoutineDetailScreen />);
    expect(screen.getByTestId('routine-detail')).toBeTruthy();
    expect(screen.queryByTestId('routine-not-found')).toBeNull();
  });

  it('no permite eliminar la rutina que usa la sesión activa', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    useWorkoutStore.getState().startSessionFromRoutine(getRoutineById(mockRoutineId)!);
    await render(<RoutineDetailScreen />);

    await fireEvent.press(screen.getByTestId('routine-delete-button'));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('routine-action-error')).toBeTruthy();
    expect(getRoutineById(mockRoutineId)).toBeDefined();
  });

  it('un doble toque en "Duplicar como propia" crea una sola copia', async () => {
    await render(<RoutineDetailScreen />);
    const before = db.select().from(routines).all().length;

    await fireEvent.press(screen.getByTestId('routine-duplicate-button'));
    await fireEvent.press(screen.getByTestId('routine-duplicate-button'));

    expect(db.select().from(routines).all()).toHaveLength(before + 1);
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });
});
