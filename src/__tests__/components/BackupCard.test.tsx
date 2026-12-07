import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';

import { BackupCard } from '@/components/profile/BackupCard';
import { db } from '@/db/client';
import { createExercise } from '@/db/repositories/exerciseRepository';
import { createRoutine } from '@/db/repositories/routineRepository';
import { exercises, routineExercises, routines, workoutSessions, workoutSets } from '@/db/schema';
import { createTestDb } from '@/db/testing/createTestDb';
import { buildBackup } from '@/services/backup/backupService';
import { useExerciseStore } from '@/store/useExerciseStore';
import { useRoutineStore } from '@/store/useRoutineStore';

// BD en memoria para el `db` por defecto de repositorios, servicio de copias y stores.
jest.mock('@/db/client', () => {
  const { createTestDb } = jest.requireActual('@/db/testing/createTestDb');
  return { db: createTestDb().db };
});

// Sistema de ficheros en memoria: el texto escrito por la exportación se puede releer al importar.
jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {}
    write(content: string) {
      files.set(this.uri, content);
    }
    async text() {
      return files.get(this.uri) ?? '';
    }
  }
  return { File, Paths: { cache: { uri: 'file:///cache' } }, __files: files };
});

const fileSystem = jest.requireMock('expo-file-system') as { __files: Map<string, string> };
const files = fileSystem.__files;

function clearDb() {
  db.delete(workoutSets).run();
  db.delete(workoutSessions).run();
  db.delete(routineExercises).run();
  db.delete(routines).run();
  db.delete(exercises).run();
}

/** Copia JSON generada desde otra BD con 1 ejercicio y 1 rutina. */
function backupTextWithOneExerciseAndRoutine(): string {
  const other = createTestDb();
  try {
    const sentadilla = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, other.db);
    createRoutine(
      {
        name: 'Día A',
        exercises: [{ exerciseId: sentadilla.id, targetSets: 3, targetReps: '8', restSeconds: 90 }],
      },
      other.db,
    );
    return JSON.stringify(buildBackup(other.db));
  } finally {
    other.close();
  }
}

/** Prepara el selector para devolver un archivo con el contenido indicado. */
function pickFile(content: string) {
  files.set('file:///copia.json', content);
  jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: 'file:///copia.json', name: 'copia.json', size: content.length, mimeType: 'application/json' }],
  } as DocumentPicker.DocumentPickerResult);
}

let alertSpy: jest.SpyInstance;

beforeEach(() => {
  clearDb();
  files.clear();
  jest.mocked(Sharing.isAvailableAsync).mockReset().mockResolvedValue(true);
  jest.mocked(Sharing.shareAsync).mockReset().mockResolvedValue();
  jest
    .mocked(DocumentPicker.getDocumentAsync)
    .mockReset()
    .mockResolvedValue({ canceled: true, assets: null } as DocumentPicker.DocumentPickerResult);
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  alertSpy.mockRestore();
});

describe('BackupCard: exportar', () => {
  it('muestra el mensaje de éxito con el resumen y llama a shareAsync', async () => {
    createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, db);
    await render(<BackupCard />);

    await fireEvent.press(screen.getByTestId('backup-export-button'));

    expect(await screen.findByText('Copia exportada: 1 ejercicio, 0 rutinas, 0 sesiones, 0 series.')).toBeTruthy();
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      expect.stringMatching(/^file:\/\/\/cache\/repvault-backup-\d{4}-\d{2}-\d{2}\.json$/),
      expect.objectContaining({ mimeType: 'application/json' }),
    );
  });

  it('muestra el mensaje de error si la exportación falla', async () => {
    jest.mocked(Sharing.isAvailableAsync).mockResolvedValueOnce(false);
    await render(<BackupCard />);

    await fireEvent.press(screen.getByTestId('backup-export-button'));

    expect(
      await screen.findByText('Compartir archivos no está disponible en este dispositivo.'),
    ).toBeTruthy();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  it('un doble toque en exportar solo lanza una compartición', async () => {
    let finishShare: () => void = () => {};
    jest.mocked(Sharing.shareAsync).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishShare = resolve)),
    );
    await render(<BackupCard />);
    const button = screen.getByTestId('backup-export-button');

    await fireEvent.press(button);
    await fireEvent.press(button);

    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);

    await act(async () => finishShare());
    expect(await screen.findByText(/Copia exportada:/)).toBeTruthy();
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
  });
});

describe('BackupCard: importar', () => {
  it('con el selector cancelado no cambia nada', async () => {
    await render(<BackupCard />);

    await fireEvent.press(screen.getByTestId('backup-import-button'));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('backup-message')).toBeNull();
    expect(db.select().from(exercises).all()).toHaveLength(0);
  });

  it('con un archivo válido muestra la alerta con el resumen', async () => {
    pickFile(backupTextWithOneExerciseAndRoutine());
    await render(<BackupCard />);

    await fireEvent.press(screen.getByTestId('backup-import-button'));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alertSpy.mock.calls[0];
    expect(title).toBe('Importar copia de seguridad');
    expect(message).toContain('1 ejercicio, 1 rutina, 0 sesiones, 0 series');
    expect(buttons.map((b: { text: string }) => b.text)).toEqual(['Cancelar', 'Importar']);
    expect(db.select().from(exercises).all()).toHaveLength(0);
  });

  it('pulsar "Cancelar" en la alerta no importa nada', async () => {
    pickFile(backupTextWithOneExerciseAndRoutine());
    await render(<BackupCard />);
    await fireEvent.press(screen.getByTestId('backup-import-button'));

    const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons[0].onPress?.());

    expect(db.select().from(exercises).all()).toHaveLength(0);
    expect(db.select().from(routines).all()).toHaveLength(0);
    expect(screen.queryByText(/Copia importada/)).toBeNull();
  });

  it('pulsar "Importar" aplica la copia, muestra el resumen, recarga stores y llama a onImported', async () => {
    pickFile(backupTextWithOneExerciseAndRoutine());
    const onImported = jest.fn();
    await render(<BackupCard onImported={onImported} />);
    await fireEvent.press(screen.getByTestId('backup-import-button'));

    const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons[1].onPress?.());

    expect(await screen.findByText('Copia importada: 1 ejercicio, 1 rutina, 0 sesiones, 0 series.')).toBeTruthy();
    expect(db.select().from(exercises).all()).toHaveLength(1);
    expect(db.select().from(routines).all()).toHaveLength(1);

    expect(useExerciseStore.getState().exercises.map((e) => e.name)).toContain('Sentadilla');
    expect(useRoutineStore.getState().routines.map((r) => r.name)).toContain('Día A');
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it('con un archivo no válido muestra el error y no abre la alerta', async () => {
    pickFile('{esto no es json');
    await render(<BackupCard />);

    await fireEvent.press(screen.getByTestId('backup-import-button'));

    expect(await screen.findByText('El archivo no es un JSON válido.')).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(db.select().from(exercises).all()).toHaveLength(0);
  });
});
