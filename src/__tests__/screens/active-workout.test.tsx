import { fireEvent, render, screen } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { Alert, Vibration } from 'react-native';

import ActiveWorkoutScreen from '@/app/workout/active';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import * as workoutRepository from '@/db/repositories/workoutRepository';
import { workoutSessions, workoutSets, exercises } from '@/db/schema';
import type { Exercise } from '@/db/schema';
import { useWorkoutStore } from '@/store/useWorkoutStore';

// BD real en memoria (mismas migraciones) para repositorios y store por defecto.
jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  return { db: createTestDb().db };
});

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
const mockStackScreen = jest.fn();

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, dismissTo: mockDismissTo }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
    Redirect: ({ href }: { href: string }) => React.createElement(Text, { testID: 'redirect' }, href),
    Stack: {
      Screen: (props: unknown) => {
        mockStackScreen(props);
        return null;
      },
    },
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

describe('ActiveWorkoutScreen (entrenamiento activo)', () => {
  let sentadilla: Exercise;
  let press: Exercise;

  const store = () => useWorkoutStore.getState();
  /** Sesiones guardadas en BD. Incluye la sembrada en beforeEach (no se cuenta como nueva). */
  const countSessions = () => db.select().from(workoutSessions).all().length;
  let baseline = 0;

  /** Sesión con Sentadilla (con rendimiento anterior de 100 kg × 5 en BD). */
  function startWithSentadilla() {
    store().startSession('Pierna');
    store().addExerciseToSession(sentadilla);
  }

  beforeEach(() => {
    mockPush.mockClear();
    mockReplace.mockClear();
    mockDismissTo.mockClear();
    mockStackScreen.mockClear();
    jest.restoreAllMocks();
    resetStore();
    db.delete(workoutSets).run();
    db.delete(workoutSessions).run();
    db.delete(exercises).run();

    sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, db);
    press = createExercise(
      { name: 'Press banca', muscleGroup: 'chest', coachNotes: 'Escápulas retraídas' },
      db,
    );

    const startedAt = new Date(Date.now() - 7 * DAY);
    workoutRepository.saveWorkoutSession(
      {
        routineId: null,
        name: 'Pierna anterior',
        startedAt,
        endedAt: new Date(startedAt.getTime() + 3_600_000),
        notes: null,
        sets: [{ exerciseId: sentadilla.id, exerciseOrder: 0, setNumber: 1, weightKg: 100, reps: 5, rpe: null }],
      },
      db,
    );
    baseline = countSessions();
  });

  it('redirige a /workout si no hay sesión activa', async () => {
    await render(<ActiveWorkoutScreen />);

    expect(screen.getByTestId('redirect')).toHaveTextContent('/workout');
    expect(screen.queryByTestId('session-stopwatch')).toBeNull();
  });

  it('muestra cronómetro, ejercicio con serie y referencia anterior', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);

    // Cronómetro sobre reloj real: bajo carga el primer render puede tardar segundos, así que solo exigimos < 1 min.
    expect(screen.getByTestId('session-stopwatch')).toHaveTextContent(/^00:\d{2}$/);
    expect(screen.getByText('Pierna')).toBeOnTheScreen();
    expect(screen.getByTestId(`session-exercise-${sentadilla.id}`)).toBeOnTheScreen();
    expect(screen.getByTestId(`set-row-${sentadilla.id}-0`)).toBeOnTheScreen();
    expect(screen.getByTestId(`set-previous-${sentadilla.id}-0`)).toHaveTextContent('100 kg × 5');
    expect(screen.queryByTestId('session-empty')).toBeNull();
  });

  it('permite salir con el botón atrás (minimizar) pero sin gesto de deslizar', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);

    const options = mockStackScreen.mock.calls.at(-1)?.[0]?.options;
    expect(options).toMatchObject({ gestureEnabled: false });
    // Ocultar el botón atrás dejaba la pantalla sin salida en iOS (solo terminar o descartar).
    expect(options?.headerBackVisible).not.toBe(false);
  });

  it('muestra el estado vacío cuando no hay ejercicios', async () => {
    store().startSession();
    await render(<ActiveWorkoutScreen />);

    expect(screen.getByTestId('session-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('rest-timer-banner')).toBeNull();
  });

  it('escribir kilos y repeticiones actualiza el store', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);

    await fireEvent.changeText(screen.getByTestId(`set-weight-${sentadilla.id}-0`), '42,5');
    await fireEvent.changeText(screen.getByTestId(`set-reps-${sentadilla.id}-0`), '8');

    expect(store().activeSession?.exercises[0]?.sets[0]).toMatchObject({ weightKg: 42.5, reps: 8 });
  });

  it('marcar la serie la completa, muestra el banner de descanso de 90 s', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);

    await fireEvent.changeText(screen.getByTestId(`set-reps-${sentadilla.id}-0`), '5');
    await fireEvent.press(screen.getByTestId(`set-complete-${sentadilla.id}-0`));

    expect(store().activeSession?.exercises[0]?.sets[0]?.completed).toBe(true);
    expect(screen.getByTestId('rest-timer-banner')).toBeOnTheScreen();
    expect(screen.getByTestId('rest-remaining')).toHaveTextContent(/^01:(29|30)$/);
  });

  it('sin repeticiones no completa la serie y muestra un aviso', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);

    await fireEvent.press(screen.getByTestId(`set-complete-${sentadilla.id}-0`));

    expect(store().activeSession?.exercises[0]?.sets[0]?.completed).toBe(false);
    expect(screen.getByTestId(`set-hint-${sentadilla.id}-0`)).toBeOnTheScreen();
    expect(screen.queryByTestId('rest-timer-banner')).toBeNull();
  });

  it('+15 y -15 ajustan el descanso en curso', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId(`set-reps-${sentadilla.id}-0`), '5');
    await fireEvent.press(screen.getByTestId(`set-complete-${sentadilla.id}-0`));
    const endsAt = store().restEndsAt;

    await fireEvent.press(screen.getByTestId('rest-plus-15'));
    expect(store().restEndsAt).toBe((endsAt ?? 0) + 15_000);

    await fireEvent.press(screen.getByTestId('rest-minus-15'));
    await fireEvent.press(screen.getByTestId('rest-minus-15'));
    expect(store().restEndsAt).toBe((endsAt ?? 0) - 15_000);
    expect(screen.getByTestId('rest-timer-banner')).toBeOnTheScreen();
  });

  it('un descanso ya vencido al montar se detiene sin vibrar', async () => {
    const vibrateSpy = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
    startWithSentadilla();
    useWorkoutStore.setState({
      restEndsAt: Date.now() - 60_000,
      restTimerSeconds: 90,
      isRestTimerRunning: true,
    });
    await render(<ActiveWorkoutScreen />);

    expect(store().isRestTimerRunning).toBe(false);
    expect(screen.queryByTestId('rest-timer-banner')).toBeNull();
    expect(vibrateSpy).not.toHaveBeenCalled();
  });

  it('Saltar oculta el banner de descanso', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId(`set-reps-${sentadilla.id}-0`), '5');
    await fireEvent.press(screen.getByTestId(`set-complete-${sentadilla.id}-0`));

    await fireEvent.press(screen.getByTestId('rest-skip'));

    expect(screen.queryByTestId('rest-timer-banner')).toBeNull();
    expect(store().isRestTimerRunning).toBe(false);
  });

  it('"+ Añadir serie" añade una fila copiando peso y reps de la anterior', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId(`set-weight-${sentadilla.id}-0`), '60');
    await fireEvent.changeText(screen.getByTestId(`set-reps-${sentadilla.id}-0`), '8');

    await fireEvent.press(screen.getByTestId(`add-set-${sentadilla.id}`));

    expect(screen.getByTestId(`set-row-${sentadilla.id}-1`)).toBeOnTheScreen();
    expect(screen.getByTestId(`set-weight-${sentadilla.id}-1`)).toHaveProp('value', '60');
    expect(screen.getByTestId(`set-reps-${sentadilla.id}-1`)).toHaveProp('value', '8');
  });

  it('las notas de la entrenadora se muestran y ocultan con el toggle', async () => {
    store().startSession();
    store().addExerciseToSession(press);
    await render(<ActiveWorkoutScreen />);

    expect(screen.queryByTestId(`coach-notes-${press.id}`)).toBeNull();

    await fireEvent.press(screen.getByTestId(`coach-notes-toggle-${press.id}`));
    expect(screen.getByTestId(`coach-notes-${press.id}`)).toHaveTextContent('Escápulas retraídas');
    expect(screen.getByText('Ocultar notas de la entrenadora')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId(`coach-notes-toggle-${press.id}`));
    expect(screen.queryByTestId(`coach-notes-${press.id}`)).toBeNull();
  });

  it('añadir ejercicio desde el selector lo incorpora a la sesión', async () => {
    store().startSession();
    await render(<ActiveWorkoutScreen />);

    await fireEvent.press(screen.getByTestId('add-exercise-to-session-button'));
    await fireEvent.press(screen.getByTestId(`exercise-picker-item-${sentadilla.id}`));

    expect(store().activeSession?.exercises.map((e) => e.name)).toEqual(['Sentadilla']);
    expect(screen.getByTestId(`session-exercise-${sentadilla.id}`)).toBeOnTheScreen();
  });

  it('terminar: abre el modal, guarda la sesión y navega al detalle', async () => {
    const saveSpy = jest.spyOn(workoutRepository, 'saveWorkoutSession');
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);
    await fireEvent.changeText(screen.getByTestId(`set-weight-${sentadilla.id}-0`), '100');
    await fireEvent.changeText(screen.getByTestId(`set-reps-${sentadilla.id}-0`), '5');
    await fireEvent.press(screen.getByTestId(`set-complete-${sentadilla.id}-0`));

    await fireEvent.press(screen.getByTestId('finish-workout-button'));

    expect(screen.getByTestId('finish-workout-modal')).toBeOnTheScreen();
    expect(screen.getByTestId('finish-sets')).toHaveTextContent('1');
    expect(screen.getByTestId('finish-volume')).toHaveTextContent('500 kg');

    await fireEvent.changeText(screen.getByTestId('finish-notes-input'), 'Buen día');
    await fireEvent.press(screen.getByTestId('confirm-finish-button'));

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy.mock.calls[0]?.[0]).toMatchObject({ name: 'Pierna', notes: 'Buen día' });
    expect(saveSpy.mock.calls[0]?.[0].sets).toHaveLength(1);

    const saved = db.select().from(workoutSessions).where(eq(workoutSessions.name, 'Pierna')).all();
    expect(saved).toHaveLength(1);
    expect(saved[0]?.notes).toBe('Buen día');
    expect(countSessions()).toBe(baseline + 1);

    expect(store().activeSession).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/workout/[id]',
      params: { id: saved[0]?.id },
    });
    expect(screen.queryByTestId('redirect')).toBeNull();
  });

  it('terminar sin series completadas muestra el error y conserva la sesión', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);

    await fireEvent.press(screen.getByTestId('finish-workout-button'));
    await fireEvent.press(screen.getByTestId('confirm-finish-button'));

    expect(screen.getByTestId('finish-error')).toHaveTextContent(
      'Completa al menos una serie antes de terminar el entrenamiento.',
    );
    expect(store().activeSession).not.toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(countSessions()).toBe(baseline);
  });

  it('"Seguir entrenando" cierra el modal sin guardar', async () => {
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);

    await fireEvent.press(screen.getByTestId('finish-workout-button'));
    await fireEvent.press(screen.getByTestId('cancel-finish-button'));

    expect(store().activeSession).not.toBeNull();
    expect(countSessions()).toBe(baseline);
  });

  it('descartar pide confirmación y, al aceptar, borra la sesión sin guardar', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    startWithSentadilla();
    await render(<ActiveWorkoutScreen />);

    await fireEvent.press(screen.getByTestId('discard-workout-button'));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    const buttons = alertSpy.mock.calls[0]?.[2] ?? [];
    const confirm = buttons.find((b) => b.text === 'Descartar');
    expect(confirm?.onPress).toBeDefined();

    confirm?.onPress?.();

    expect(store().activeSession).toBeNull();
    expect(mockDismissTo).toHaveBeenCalledWith('/workout');
    expect(mockReplace).not.toHaveBeenCalled();
    expect(countSessions()).toBe(baseline);
  });
});
