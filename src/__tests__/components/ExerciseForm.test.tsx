import { fireEvent, render, screen } from '@testing-library/react-native';

import { ExerciseForm } from '@/components/exercises/ExerciseForm';

describe('ExerciseForm', () => {
  it('muestra error y no envía si el nombre está vacío', async () => {
    const onSubmit = jest.fn();
    await render(<ExerciseForm submitLabel="Guardar" onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByTestId('exercise-name-input'), '   ');
    await fireEvent.press(screen.getByTestId('exercise-submit-button'));

    expect(screen.getByTestId('exercise-name-error')).toHaveTextContent('El nombre es obligatorio');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('no muestra error de nombre antes de intentar enviar', async () => {
    await render(<ExerciseForm submitLabel="Guardar" onSubmit={jest.fn()} />);

    expect(screen.queryByTestId('exercise-name-error')).toBeNull();
  });

  it('muestra error y no envía si la URL del vídeo no es válida', async () => {
    const onSubmit = jest.fn();
    await render(<ExerciseForm submitLabel="Guardar" onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByTestId('exercise-name-input'), 'Curl');
    await fireEvent.changeText(screen.getByTestId('exercise-video-input'), 'ftp://no-valida');
    await fireEvent.press(screen.getByTestId('exercise-submit-button'));

    expect(screen.getByTestId('exercise-video-error')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('envía los valores normalizados (trim y null para campos vacíos)', async () => {
    const onSubmit = jest.fn();
    await render(<ExerciseForm submitLabel="Guardar" onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByTestId('exercise-name-input'), '  Press banca  ');
    await fireEvent.changeText(screen.getByTestId('exercise-equipment-input'), '   ');
    await fireEvent.changeText(screen.getByTestId('exercise-notes-input'), '');
    await fireEvent.changeText(screen.getByTestId('exercise-video-input'), '');
    await fireEvent.press(screen.getByTestId('exercise-submit-button'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Press banca',
      muscleGroup: 'chest',
      equipment: null,
      coachNotes: null,
      videoUrl: null,
      isFromCoach: true,
    });
  });

  it('envía el grupo muscular y los campos informados', async () => {
    const onSubmit = jest.fn();
    await render(<ExerciseForm submitLabel="Guardar" onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByTestId('exercise-name-input'), 'Remo');
    await fireEvent.press(screen.getByTestId('form-muscle-chip-back'));
    await fireEvent.changeText(screen.getByTestId('exercise-equipment-input'), ' Mancuerna ');
    await fireEvent.changeText(screen.getByTestId('exercise-notes-input'), ' Codo pegado ');
    await fireEvent.changeText(screen.getByTestId('exercise-video-input'), ' https://www.youtube.com/watch?v=x ');
    await fireEvent(screen.getByTestId('exercise-coach-switch'), 'valueChange', false);
    await fireEvent.press(screen.getByTestId('exercise-submit-button'));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Remo',
      muscleGroup: 'back',
      equipment: 'Mancuerna',
      coachNotes: 'Codo pegado',
      videoUrl: 'https://www.youtube.com/watch?v=x',
      isFromCoach: false,
    });
  });

  it('ignora un segundo toque tras un guardado correcto', async () => {
    const onSubmit = jest.fn(() => true);
    await render(<ExerciseForm submitLabel="Guardar" onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByTestId('exercise-name-input'), 'Press banca');
    await fireEvent.press(screen.getByTestId('exercise-submit-button'));
    await fireEvent.press(screen.getByTestId('exercise-submit-button'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('permite reintentar si el guardado falla', async () => {
    const onSubmit = jest.fn(() => false);
    await render(<ExerciseForm submitLabel="Guardar" onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByTestId('exercise-name-input'), 'Press banca');
    await fireEvent.press(screen.getByTestId('exercise-submit-button'));
    await fireEvent.press(screen.getByTestId('exercise-submit-button'));

    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});
