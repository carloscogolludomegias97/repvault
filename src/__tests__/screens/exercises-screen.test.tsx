import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';

import ExercisesScreen from '@/app/(tabs)/index';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import { exercises } from '@/db/schema';
import { seedIfEmpty } from '@/db/seed';
import { useExerciseStore } from '@/store/useExerciseStore';

// La app usa `db` (expo-sqlite) por defecto: en Jest lo sustituimos por una base SQLite
// en memoria con las mismas migraciones. Así repositorios, store y seed usan la misma BD.
jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  const testDb = createTestDb();
  return { db: testDb.db };
});

const mockPush = jest.fn();

// expo-router: la navegación se mockea; useFocusEffect se comporta como useEffect.
jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return {
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
    useRouter: () => ({ push: mockPush, back: jest.fn() }),
  };
});

const rowName = (name: string) => {
  const row = db.select().from(exercises).where(eq(exercises.name, name)).get();
  if (!row) throw new Error(`Ejercicio de prueba no encontrado: ${name}`);
  return row;
};

/** Nombres de las filas visibles, en el orden en que se renderizan. */
const visibleNames = () =>
  screen.queryAllByTestId(/^exercise-item-/).map((node) => {
    const id = String(node.props.testID).replace('exercise-item-', '');
    return db.select().from(exercises).where(eq(exercises.id, id)).get()?.name;
  });

describe('ExercisesScreen (biblioteca de ejercicios)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    db.delete(exercises).run();
    seedIfEmpty(db);
    useExerciseStore.getState().reset();
  });

  it('muestra la lista con los ejercicios sembrados', async () => {
    await render(<ExercisesScreen />);
    expect(screen.getByTestId('exercise-list')).toBeOnTheScreen();

    await waitFor(() => expect(visibleNames()).toHaveLength(10));
    expect(screen.getByText('Press banca')).toBeOnTheScreen();
    expect(screen.queryByTestId('exercise-loading')).toBeNull();
    expect(screen.queryByTestId('exercise-error')).toBeNull();
  });

  it('muestra el badge de notas en los ejercicios que tienen notas', async () => {
    await render(<ExercisesScreen />);

    const press = rowName('Press banca');
    expect(screen.getByTestId(`exercise-notes-badge-${press.id}`)).toBeOnTheScreen();
  });

  it('no muestra badge de notas si el ejercicio no tiene notas', async () => {
    const sinNotas = createExercise({ name: 'Elevación lateral', muscleGroup: 'shoulders' }, db);
    await render(<ExercisesScreen />);

    expect(screen.getByTestId(`exercise-item-${sinNotas.id}`)).toBeOnTheScreen();
    expect(screen.queryByTestId(`exercise-notes-badge-${sinNotas.id}`)).toBeNull();
  });

  it('filtra la lista al escribir en la búsqueda', async () => {
    await render(<ExercisesScreen />);

    await fireEvent.changeText(screen.getByTestId('exercise-search-input'), 'PESO muerto');

    expect(visibleNames()).toEqual(['Peso muerto rumano']);
    expect(screen.queryByTestId(`exercise-item-${rowName('Press banca').id}`)).toBeNull();
  });

  it('muestra el estado vacío con mensaje de búsqueda sin resultados', async () => {
    await render(<ExercisesScreen />);

    await fireEvent.changeText(screen.getByTestId('exercise-search-input'), 'zzz-no-existe');

    expect(screen.getByTestId('exercise-empty')).toBeOnTheScreen();
    expect(screen.getByText('Sin resultados')).toBeOnTheScreen();
  });

  it('muestra el estado vacío inicial cuando no hay ejercicios', async () => {
    db.delete(exercises).run();
    await render(<ExercisesScreen />);

    expect(screen.getByTestId('exercise-empty')).toBeOnTheScreen();
    expect(screen.getByText('Aún no hay ejercicios')).toBeOnTheScreen();
  });

  it('filtra por grupo muscular con los chips', async () => {
    await render(<ExercisesScreen />);

    await fireEvent.press(screen.getByTestId('muscle-chip-chest'));

    expect(visibleNames()).toEqual(['Press banca']);

    await fireEvent.press(screen.getByTestId('muscle-chip-all'));

    expect(visibleNames()).toHaveLength(10);
  });

  it('alterna el filtro "Solo entrenadora"', async () => {
    await render(<ExercisesScreen />);

    const burpees = rowName('Burpees');
    expect(screen.getByTestId(`exercise-item-${burpees.id}`)).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('only-coach-toggle'));

    expect(screen.queryByTestId(`exercise-item-${burpees.id}`)).toBeNull();
    expect(visibleNames()).toHaveLength(9);

    await fireEvent.press(screen.getByTestId('only-coach-toggle'));

    expect(screen.getByTestId(`exercise-item-${burpees.id}`)).toBeOnTheScreen();
  });

  it('el botón + navega a la pantalla de nuevo ejercicio', async () => {
    await render(<ExercisesScreen />);

    await fireEvent.press(screen.getByTestId('add-exercise-fab'));

    expect(mockPush).toHaveBeenCalledWith('/exercise/new');
  });

  it('pulsar una fila navega a la edición con el id del ejercicio', async () => {
    await render(<ExercisesScreen />);

    const press = rowName('Press banca');
    await fireEvent.press(screen.getByTestId(`exercise-item-${press.id}`));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise/[id]', params: { id: press.id } });
  });
});
