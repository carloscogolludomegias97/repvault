import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import RoutinesScreen from '@/app/(tabs)/routines';
import { db } from '@/db/client';
import { createRoutine } from '@/db/repositories/routineRepository';
import { exercises, routineExercises, routines, workoutSessions, workoutSets } from '@/db/schema';
import { seedIfEmpty, seedRoutinesIfEmpty } from '@/db/seed';
import { useRoutineStore } from '@/store/useRoutineStore';
import { useWorkoutStore } from '@/store/useWorkoutStore';

// BD real en memoria (mismas migraciones) para repositorios, store y hook de inicio.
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

const SUPERIOR = 'Tren Superior — Entrenadora';
const INFERIOR = 'Tren Inferior — Entrenadora';

/** id de la rutina por nombre (lee la BD de prueba). */
const idOf = (name: string) => {
  const row = db.select().from(routines).all().find((r) => r.name === name);
  if (!row) throw new Error(`Rutina de prueba no encontrada: ${name}`);
  return row.id;
};

/** Tarjeta por su etiqueta de accesibilidad (nombre, nº de ejercicios y origen). */
const cardLabel = (name: string, count: number, coach: boolean) =>
  `${name}, ${count} ${count === 1 ? 'ejercicio' : 'ejercicios'}${coach ? ', de la entrenadora' : ''}`;

const visibleNames = () =>
  screen.queryAllByTestId(/^routine-item-/).map((node) => {
    const id = String(node.props.testID).replace('routine-item-', '');
    return db.select().from(routines).all().find((r) => r.id === id)?.name;
  });

describe('RoutinesScreen (pestaña Rutinas)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockNavigate.mockClear();
    mockReplace.mockClear();
    jest.restoreAllMocks();

    db.delete(workoutSets).run();
    db.delete(workoutSessions).run();
    db.delete(routineExercises).run();
    db.delete(routines).run();
    db.delete(exercises).run();
    seedIfEmpty(db);
    seedRoutinesIfEmpty(db);

    useRoutineStore.getState().reset();
    useWorkoutStore.getState().discardSession();
  });

  it('muestra las rutinas sembradas con su badge de entrenadora y el nº de ejercicios', async () => {
    await render(<RoutinesScreen />);

    await waitFor(() => expect(visibleNames()).toHaveLength(2));
    const superior = idOf(SUPERIOR);
    const inferior = idOf(INFERIOR);

    expect(screen.getByTestId(`routine-coach-badge-${superior}`)).toBeOnTheScreen();
    expect(screen.getByTestId(`routine-coach-badge-${inferior}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(cardLabel(SUPERIOR, 5, true))).toBeOnTheScreen();
    expect(screen.getByLabelText(cardLabel(INFERIOR, 4, true))).toBeOnTheScreen();
    expect(screen.getByText('5 ejercicios')).toBeOnTheScreen();
    expect(screen.getByText('4 ejercicios')).toBeOnTheScreen();
    expect(screen.queryByTestId('routine-empty')).toBeNull();
  });

  it('muestra los grupos musculares principales de cada rutina', async () => {
    await render(<RoutinesScreen />);

    await waitFor(() => expect(visibleNames()).toHaveLength(2));
    // Superior: back x2 (primero por frecuencia), luego chest y shoulders (orden de aparición); arms queda fuera.
    expect(screen.getByText('Espalda · Pecho · Hombros')).toBeOnTheScreen();
  });

  it('filtra por origen: entrenadora y mías', async () => {
    createRoutine(
      {
        name: 'Mi rutina',
        exercises: [
          {
            exerciseId: db.select().from(exercises).all()[0]!.id,
            targetSets: 3,
            targetReps: '10',
            restSeconds: 90,
          },
        ],
      },
      db,
    );
    await render(<RoutinesScreen />);
    await waitFor(() => expect(visibleNames()).toHaveLength(3));

    await fireEvent.press(screen.getByTestId('routine-filter-mine'));
    expect(visibleNames()).toEqual(['Mi rutina']);
    expect(screen.queryByTestId(`routine-coach-badge-${idOf('Mi rutina')}`)).toBeNull();

    await fireEvent.press(screen.getByTestId('routine-filter-coach'));
    expect(visibleNames()).toEqual([INFERIOR, SUPERIOR]);

    await fireEvent.press(screen.getByTestId('routine-filter-all'));
    expect(visibleNames()).toHaveLength(3);
  });

  it('busca por nombre sin distinguir mayúsculas', async () => {
    await render(<RoutinesScreen />);
    await waitFor(() => expect(visibleNames()).toHaveLength(2));

    await fireEvent.changeText(screen.getByTestId('routine-search-input'), 'INFERIOR');

    expect(visibleNames()).toEqual([INFERIOR]);
  });

  it('muestra el estado vacío de búsqueda sin resultados', async () => {
    await render(<RoutinesScreen />);

    await fireEvent.changeText(screen.getByTestId('routine-search-input'), 'zzz-no-existe');

    expect(screen.getByTestId('routine-empty')).toBeOnTheScreen();
    expect(screen.getByText('Sin resultados')).toBeOnTheScreen();
  });

  it('muestra el estado vacío inicial cuando no hay rutinas', async () => {
    db.delete(routineExercises).run();
    db.delete(routines).run();
    await render(<RoutinesScreen />);

    expect(screen.getByTestId('routine-empty')).toBeOnTheScreen();
    expect(screen.getByText('Aún no hay rutinas')).toBeOnTheScreen();
  });

  it('el botón + navega al formulario de nueva rutina', async () => {
    await render(<RoutinesScreen />);

    await fireEvent.press(screen.getByTestId('add-routine-fab'));

    expect(mockPush).toHaveBeenCalledWith('/routine/new');
  });

  it('pulsar la tarjeta abre el detalle de la rutina', async () => {
    await render(<RoutinesScreen />);
    await waitFor(() => expect(visibleNames()).toHaveLength(2));

    await fireEvent.press(screen.getByLabelText(cardLabel(SUPERIOR, 5, true)));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/routine/[id]', params: { id: idOf(SUPERIOR) } });
  });

  it('"Entrenar" inicia la sesión desde la rutina y navega a la sesión activa', async () => {
    await render(<RoutinesScreen />);
    await waitFor(() => expect(visibleNames()).toHaveLength(2));
    const id = idOf(INFERIOR);

    await fireEvent.press(screen.getByTestId(`routine-train-${id}`));

    const session = useWorkoutStore.getState().activeSession;
    expect(session).toMatchObject({ name: INFERIOR, routineId: id });
    expect(session?.exercises.map((e) => e.name)).toEqual([
      'Sentadilla trasera con barra',
      'Peso muerto rumano',
      'Hip thrust',
      'Plancha frontal',
    ]);
    expect(mockNavigate).toHaveBeenCalledWith('/workout/active');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('un doble toque en "Entrenar" continúa la misma sesión sin preguntar', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<RoutinesScreen />);
    await waitFor(() => expect(visibleNames()).toHaveLength(2));
    const id = idOf(INFERIOR);

    await fireEvent.press(screen.getByTestId(`routine-train-${id}`));
    const sessionId = useWorkoutStore.getState().activeSession?.id;
    await fireEvent.press(screen.getByTestId(`routine-train-${id}`));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(useWorkoutStore.getState().activeSession?.id).toBe(sessionId);
    expect(mockNavigate).toHaveBeenCalledTimes(2);
  });

  it('no inicia una rutina sin ejercicios', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const id = idOf(INFERIOR);
    db.delete(routineExercises).run();
    await render(<RoutinesScreen />);
    await waitFor(() => expect(visibleNames()).toHaveLength(2));

    await fireEvent.press(screen.getByTestId(`routine-train-${id}`));

    expect(alertSpy).toHaveBeenCalledWith('Rutina vacía', expect.any(String));
    expect(useWorkoutStore.getState().activeSession).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  describe('con una sesión activa', () => {
    let alertSpy: jest.SpyInstance;

    beforeEach(() => {
      useWorkoutStore.getState().startSession('Pierna libre');
      alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    });

    it('pregunta antes de iniciar otra sesión y no la reemplaza sin confirmar', async () => {
      await render(<RoutinesScreen />);
      await waitFor(() => expect(visibleNames()).toHaveLength(2));

      await fireEvent.press(screen.getByTestId(`routine-train-${idOf(SUPERIOR)}`));

      expect(alertSpy).toHaveBeenCalledWith(
        'Ya hay un entrenamiento en curso',
        'Tienes "Pierna libre" sin terminar.',
        expect.any(Array),
      );
      expect(useWorkoutStore.getState().activeSession?.name).toBe('Pierna libre');
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it('"Continuar" abre la sesión activa sin tocarla', async () => {
      await render(<RoutinesScreen />);
      await waitFor(() => expect(visibleNames()).toHaveLength(2));
      const sessionId = useWorkoutStore.getState().activeSession?.id;

      await fireEvent.press(screen.getByTestId(`routine-train-${idOf(SUPERIOR)}`));
      const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
      buttons.find((b) => b.text === 'Continuar')?.onPress?.();

      expect(useWorkoutStore.getState().activeSession?.id).toBe(sessionId);
      expect(mockNavigate).toHaveBeenCalledWith('/workout/active');
    });

    it('"Descartar y empezar" descarta la sesión actual e inicia la rutina', async () => {
      await render(<RoutinesScreen />);
      await waitFor(() => expect(visibleNames()).toHaveLength(2));
      const id = idOf(SUPERIOR);

      await fireEvent.press(screen.getByTestId(`routine-train-${id}`));
      const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; style?: string; onPress?: () => void }[];
      const discard = buttons.find((b) => b.text === 'Descartar y empezar');
      expect(discard?.style).toBe('destructive');
      discard?.onPress?.();

      expect(useWorkoutStore.getState().activeSession).toMatchObject({ name: SUPERIOR, routineId: id });
      expect(mockNavigate).toHaveBeenCalledWith('/workout/active');
      // La sesión descartada no llega al historial.
      expect(db.select().from(workoutSessions).all()).toHaveLength(0);
    });

    it('"Cancelar" no cambia nada', async () => {
      await render(<RoutinesScreen />);
      await waitFor(() => expect(visibleNames()).toHaveLength(2));
      const sessionId = useWorkoutStore.getState().activeSession?.id;

      await fireEvent.press(screen.getByTestId(`routine-train-${idOf(INFERIOR)}`));
      const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
      buttons.find((b) => b.text === 'Cancelar')?.onPress?.();

      expect(useWorkoutStore.getState().activeSession?.id).toBe(sessionId);
      expect(mockNavigate).not.toHaveBeenCalled();
    });
  });
});
