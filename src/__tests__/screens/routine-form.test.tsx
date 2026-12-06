import { fireEvent, render, screen } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';

import { RoutineForm } from '@/components/routines/RoutineForm';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import { exercises, routineExercises, routines } from '@/db/schema';
import type { RoutineDetail, RoutineInput } from '@/types/routine';

// BD real en memoria para el selector de ejercicios (RoutineExercisePickerModal).
jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  return { db: createTestDb().db };
});

const idOf = (name: string) => {
  const row = db.select().from(exercises).where(eq(exercises.name, name)).get();
  if (!row) throw new Error(`Ejercicio de prueba no encontrado: ${name}`);
  return row.id;
};

const pick = async (name: string) => {
  await fireEvent.press(screen.getByTestId('routine-add-exercise-button'));
  await fireEvent.press(screen.getByTestId(`routine-picker-item-${idOf(name)}`));
};

describe('RoutineForm (constructor de rutinas)', () => {
  beforeEach(() => {
    db.delete(routineExercises).run();
    db.delete(routines).run();
    db.delete(exercises).run();
    createExercise({ name: 'Press banca', muscleGroup: 'chest' }, db);
    createExercise({ name: 'Remo con mancuerna', muscleGroup: 'back' }, db);
    createExercise({ name: 'Curl de bíceps', muscleGroup: 'arms' }, db);
  });

  it('añade ejercicios desde el selector con valores por defecto', async () => {
    const onSubmit = jest.fn(() => true);
    await render(<RoutineForm submitLabel="Guardar" onSubmit={onSubmit} />);

    await pick('Press banca');

    expect(screen.getByTestId('routine-form-exercise-0')).toBeOnTheScreen();
    expect(screen.getByTestId('target-sets-0').props.value).toBe('3');
    expect(screen.getByTestId('target-reps-0').props.value).toBe('10');
    expect(screen.getByTestId('rest-seconds-0').props.value).toBe('90');
    expect(screen.queryByTestId('routine-form-no-exercises')).toBeNull();
  });

  it('no permite añadir dos veces el mismo ejercicio (queda deshabilitado en el selector)', async () => {
    await render(<RoutineForm submitLabel="Guardar" onSubmit={jest.fn(() => true)} />);
    await pick('Press banca');

    await fireEvent.press(screen.getByTestId('routine-add-exercise-button'));

    expect(screen.getByTestId(`routine-picker-item-${idOf('Press banca')}`).props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
  });

  it('sube y baja ejercicios; los botones de los extremos quedan deshabilitados', async () => {
    await render(<RoutineForm submitLabel="Guardar" onSubmit={jest.fn(() => true)} />);
    await pick('Press banca');
    await pick('Remo con mancuerna');
    await pick('Curl de bíceps');

    expect(screen.getByTestId('move-up-0').props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
    expect(screen.getByTestId('move-down-2').props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );

    await fireEvent.press(screen.getByTestId('move-down-0'));
    expect(screen.getByTestId('routine-form-exercise-0')).toHaveTextContent(/^1\. Remo con mancuerna/);
    expect(screen.getByTestId('routine-form-exercise-1')).toHaveTextContent(/^2\. Press banca/);

    await fireEvent.press(screen.getByTestId('move-up-2'));
    expect(screen.getByTestId('routine-form-exercise-1')).toHaveTextContent(/^2\. Curl de bíceps/);
    expect(screen.getByTestId('routine-form-exercise-2')).toHaveTextContent(/^3\. Press banca/);
  });

  it('envía el orden reordenado al guardar', async () => {
    const onSubmit = jest.fn((_input: RoutineInput) => true);
    await render(<RoutineForm submitLabel="Guardar" onSubmit={onSubmit} />);
    await pick('Press banca');
    await pick('Remo con mancuerna');
    await pick('Curl de bíceps');
    await fireEvent.press(screen.getByTestId('move-down-0')); // Remo, Press, Curl
    await fireEvent.press(screen.getByTestId('move-down-1')); // Remo, Curl, Press

    await fireEvent.changeText(screen.getByTestId('routine-name-input'), '  Tren superior  ');
    await fireEvent.press(screen.getByTestId('routine-submit-button'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const input = onSubmit.mock.calls[0]?.[0];
    expect(input).toMatchObject({ name: '  Tren superior  ', isFromCoach: false, description: null });
    expect(input?.exercises.map((e) => e.exerciseId)).toEqual([
      idOf('Remo con mancuerna'),
      idOf('Curl de bíceps'),
      idOf('Press banca'),
    ]);
  });

  it('edita las repeticiones a "8-10" y la envía tal cual (el repositorio la normaliza)', async () => {
    const onSubmit = jest.fn((_input: RoutineInput) => true);
    await render(<RoutineForm submitLabel="Guardar" onSubmit={onSubmit} />);
    await fireEvent.changeText(screen.getByTestId('routine-name-input'), 'Empuje');
    await pick('Press banca');

    await fireEvent.changeText(screen.getByTestId('target-reps-0'), '8-10');
    await fireEvent.press(screen.getByTestId('routine-submit-button'));

    expect(screen.getByTestId('target-reps-0').props.value).toBe('8-10');
    expect(onSubmit.mock.calls[0]?.[0].exercises[0]).toMatchObject({
      targetSets: 3,
      targetReps: '8-10',
      restSeconds: 90,
      notes: null,
    });
  });

  it('reps inválidas: muestra el error en la fila y no llama a onSubmit', async () => {
    const onSubmit = jest.fn(() => true);
    await render(<RoutineForm submitLabel="Guardar" onSubmit={onSubmit} />);
    await fireEvent.changeText(screen.getByTestId('routine-name-input'), 'Empuje');
    await pick('Press banca');

    await fireEvent.changeText(screen.getByTestId('target-reps-0'), '10-8');
    await fireEvent.press(screen.getByTestId('routine-submit-button'));

    expect(screen.getByTestId('routine-form-exercise-error-0')).toHaveTextContent(
      'Repeticiones no válidas: usa un número ("12") o un rango ("8-10").',
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sin nombre muestra el error general y no llama a onSubmit', async () => {
    const onSubmit = jest.fn(() => true);
    await render(<RoutineForm submitLabel="Guardar" onSubmit={onSubmit} />);
    await pick('Press banca');

    await fireEvent.press(screen.getByTestId('routine-submit-button'));

    expect(screen.getByTestId('routine-form-error')).toHaveTextContent('El nombre es obligatorio.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sin ejercicios muestra el aviso y no llama a onSubmit', async () => {
    const onSubmit = jest.fn(() => true);
    await render(<RoutineForm submitLabel="Guardar" onSubmit={onSubmit} />);
    await fireEvent.changeText(screen.getByTestId('routine-name-input'), 'Vacía');

    await fireEvent.press(screen.getByTestId('routine-submit-button'));

    expect(screen.getByTestId('routine-form-error')).toHaveTextContent('Añade al menos un ejercicio a la rutina.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('series o descanso no numéricos se validan al guardar', async () => {
    const onSubmit = jest.fn(() => true);
    await render(<RoutineForm submitLabel="Guardar" onSubmit={onSubmit} />);
    await fireEvent.changeText(screen.getByTestId('routine-name-input'), 'Empuje');
    await pick('Press banca');

    await fireEvent.changeText(screen.getByTestId('target-sets-0'), '');
    await fireEvent.press(screen.getByTestId('routine-submit-button'));

    expect(screen.getByTestId('routine-form-exercise-error-0')).toHaveTextContent('Las series deben estar entre 1 y 20.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('el chip de descanso rellena el campo', async () => {
    await render(<RoutineForm submitLabel="Guardar" onSubmit={jest.fn(() => true)} />);
    await pick('Press banca');

    await fireEvent.press(screen.getByTestId('rest-chip-0-120'));

    expect(screen.getByTestId('rest-seconds-0').props.value).toBe('120');
  });

  it('quitar un ejercicio lo elimina de la lista', async () => {
    await render(<RoutineForm submitLabel="Guardar" onSubmit={jest.fn(() => true)} />);
    await pick('Press banca');
    await pick('Remo con mancuerna');

    await fireEvent.press(screen.getByTestId('remove-exercise-0'));

    expect(screen.getByTestId('routine-form-exercise-0')).toHaveTextContent(/^1\. Remo con mancuerna/);
    expect(screen.queryByTestId('routine-form-exercise-1')).toBeNull();
  });

  it('precarga los valores iniciales en modo edición', async () => {
    const initial: RoutineDetail = {
      id: 'r1',
      name: 'Existente',
      description: 'Notas',
      isFromCoach: true,
      createdAt: new Date(0),
      updatedAt: new Date(0),
      exercises: [
        {
          id: 're1',
          orderIndex: 0,
          targetSets: 4,
          targetReps: '6-8',
          restSeconds: 150,
          notes: 'Lento',
          exercise: db.select().from(exercises).where(eq(exercises.name, 'Press banca')).get()!,
        },
      ],
    };
    await render(<RoutineForm submitLabel="Actualizar" initialValues={initial} onSubmit={jest.fn(() => true)} />);

    expect(screen.getByTestId('routine-name-input').props.value).toBe('Existente');
    expect(screen.getByTestId('target-reps-0').props.value).toBe('6-8');
    expect(screen.getByTestId('target-sets-0').props.value).toBe('4');
    expect(screen.getByTestId('exercise-notes-0').props.value).toBe('Lento');
    expect(screen.getByTestId('routine-submit-button')).toHaveTextContent('Actualizar');
  });
});
