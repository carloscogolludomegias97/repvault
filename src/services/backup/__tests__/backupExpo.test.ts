/** @jest-environment node */
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';

import { createExercise } from '@/db/repositories/exerciseRepository';
import { createTestDb, type TestDb } from '@/db/testing/createTestDb';
import { exercises } from '@/db/schema';
import {
  backupFileName,
  buildBackup,
  exportBackupToJson,
  importBackup,
  pickBackupFile,
} from '@/services/backup/backupService';

// Sistema de ficheros en memoria: `text()` y `write()` comparten el mismo mapa.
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
  return {
    File,
    Paths: { cache: { uri: 'file:///cache' } },
    __files: files,
  };
});

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

const NOW = new Date('2026-12-07T10:00:00.000Z');

/** Acceso al mapa de ficheros simulado (ver mock arriba). */
const files = (jest.requireMock('expo-file-system') as { __files: Map<string, string> }).__files;

function sourceWithData(t: TestDb) {
  createExercise({ name: 'Sentadilla', muscleGroup: 'legs', isFromCoach: true }, t.db);
  createExercise({ name: 'Remo', muscleGroup: 'back', isFromCoach: false }, t.db);
}

function pickedResult(uri: string, name: string) {
  return { canceled: false, assets: [{ uri, name, size: 1, mimeType: 'application/json' }] };
}

describe('backup: wrappers de Expo', () => {
  let source: TestDb;
  let target: TestDb;

  beforeEach(() => {
    source = createTestDb();
    target = createTestDb();
    sourceWithData(source);
    files.clear();
    jest.mocked(Sharing.isAvailableAsync).mockReset().mockResolvedValue(true);
    jest.mocked(Sharing.shareAsync).mockReset().mockResolvedValue();
    jest.mocked(DocumentPicker.getDocumentAsync).mockReset().mockResolvedValue({ canceled: true, assets: null } as never);
  });

  afterEach(() => {
    source.close();
    target.close();
  });

  describe('exportBackupToJson', () => {
    it('escribe el JSON en la caché con el nombre de la copia y lo comparte como application/json', async () => {
      const result = await exportBackupToJson(source.db);

      const expectedUri = `file:///cache/${backupFileName()}`;
      expect(result.fileName).toBe(backupFileName());
      expect(result.uri).toBe(expectedUri);
      expect(result.counts).toEqual({
        exercises: 2,
        routines: 0,
        routineExercises: 0,
        workoutSessions: 0,
        workoutSets: 0,
      });

      const written = JSON.parse(files.get(expectedUri) ?? 'null') as { version: number; data: unknown };
      expect(written.version).toBe(1);
      expect(written.data).toEqual(JSON.parse(JSON.stringify(buildBackup(source.db).data)));

      expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
      expect(Sharing.shareAsync).toHaveBeenCalledWith(
        expectedUri,
        expect.objectContaining({ mimeType: 'application/json', UTI: 'public.json' }),
      );
    });

    it('lanza un error claro si compartir no está disponible', async () => {
      jest.mocked(Sharing.isAvailableAsync).mockResolvedValueOnce(false);

      await expect(exportBackupToJson(source.db)).rejects.toThrow(
        'Compartir archivos no está disponible en este dispositivo.',
      );
      expect(Sharing.shareAsync).not.toHaveBeenCalled();
    });
  });

  describe('pickBackupFile', () => {
    it('devuelve canceled si el usuario cancela el selector', async () => {
      await expect(pickBackupFile(target.db)).resolves.toEqual({ status: 'canceled' });
    });

    it('devuelve picked con el resumen si el archivo es válido, sin modificar la BD', async () => {
      files.set('file:///picked.json', JSON.stringify(buildBackup(source.db, NOW)));
      jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce(
        pickedResult('file:///picked.json', 'copia.json') as never,
      );

      const result = await pickBackupFile(target.db);

      expect(result).toMatchObject({
        status: 'picked',
        fileName: 'copia.json',
        summary: { exercises: 2, routines: 0, routineExercises: 0, workoutSessions: 0, workoutSets: 0 },
      });
      expect(target.db.select().from(exercises).all()).toHaveLength(0);
      expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith(
        expect.objectContaining({ copyToCacheDirectory: true }),
      );
    });

    it('devuelve error si el contenido no es JSON válido', async () => {
      files.set('file:///roto.json', '{esto no es json');
      jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce(
        pickedResult('file:///roto.json', 'roto.json') as never,
      );

      const result = await pickBackupFile(target.db);

      expect(result.status).toBe('error');
      if (result.status === 'error') expect(result.error).toMatch(/JSON válido/);
    });

    it('devuelve error (sin lanzar) si la lectura del archivo falla', async () => {
      jest.mocked(DocumentPicker.getDocumentAsync).mockRejectedValueOnce(new Error('Permiso denegado'));

      await expect(pickBackupFile(target.db)).resolves.toEqual({ status: 'error', error: 'Permiso denegado' });
    });
  });

  describe('importBackup', () => {
    it('devuelve imported con el resumen', () => {
      const result = importBackup(buildBackup(source.db, NOW), target.db);
      expect(result).toEqual({
        status: 'imported',
        summary: { exercises: 2, routines: 0, routineExercises: 0, workoutSessions: 0, workoutSets: 0 },
      });
    });

    it('devuelve error en lugar de lanzar cuando la importación falla', () => {
      const broken = buildBackup(source.db, NOW);
      broken.data.workoutSets = [
        {
          id: 'serie-x',
          sessionId: 'sesion-x',
          exerciseId: 'ejercicio-inexistente',
          exerciseOrder: 0,
          setNumber: 1,
          weightKg: 0,
          reps: 1,
          rpe: null,
          completed: true,
        },
      ];
      broken.data.workoutSessions = [
        {
          id: 'sesion-x',
          routineId: null,
          name: 'X',
          startedAt: NOW.toISOString(),
          endedAt: null,
          durationSeconds: null,
          notes: null,
          syncedToHealth: false,
        },
      ];

      let result: ReturnType<typeof importBackup> | undefined;
      expect(() => {
        result = importBackup(broken, target.db);
      }).not.toThrow();
      expect(result?.status).toBe('error');
      expect(target.db.select().from(exercises).all()).toHaveLength(0);
    });
  });

  // Mismo flujo que BackupCard (sin la confirmación): elegir + validar y, después, aplicar.
  const importBackupFromJson = async (db: TestDb['db']) => {
    const picked = await pickBackupFile(db);
    return picked.status === 'picked' ? importBackup(picked.backup, db) : picked;
  };

  describe('flujo completo pickBackupFile + importBackup', () => {
    it('importa de extremo a extremo: elegir, validar y aplicar', async () => {
      files.set('file:///copia.json', JSON.stringify(buildBackup(source.db, NOW)));
      jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce(
        pickedResult('file:///copia.json', 'copia.json') as never,
      );

      const result = await importBackupFromJson(target.db);

      expect(result).toEqual({
        status: 'imported',
        summary: { exercises: 2, routines: 0, routineExercises: 0, workoutSessions: 0, workoutSets: 0 },
      });
      expect(target.db.select().from(exercises).all()).toHaveLength(2);
    });

    it('devuelve canceled si el usuario cancela', async () => {
      await expect(importBackupFromJson(target.db)).resolves.toEqual({ status: 'canceled' });
      expect(target.db.select().from(exercises).all()).toHaveLength(0);
    });

    it('devuelve error si el archivo no es válido', async () => {
      files.set('file:///malo.json', '[]');
      jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce(
        pickedResult('file:///malo.json', 'malo.json') as never,
      );

      const result = await importBackupFromJson(target.db);
      expect(result.status).toBe('error');
      expect(target.db.select().from(exercises).all()).toHaveLength(0);
    });
  });
});
