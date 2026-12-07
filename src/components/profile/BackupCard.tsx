import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';

import {
  exportBackupToJson,
  importBackup,
  pickBackupFile,
  type BackupSummary,
} from '@/services/backup/backupService';
import { useExerciseStore } from '@/store/useExerciseStore';
import { useHealthStore } from '@/store/useHealthStore';
import { useRoutineStore } from '@/store/useRoutineStore';

interface BackupCardProps {
  /** Se llama tras una importación correcta (p. ej. para releer las estadísticas). */
  onImported?: () => void;
}

type Message = { kind: 'success' | 'error'; text: string };

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function describeSummary(s: BackupSummary): string {
  return [
    plural(s.exercises, 'ejercicio', 'ejercicios'),
    plural(s.routines, 'rutina', 'rutinas'),
    plural(s.workoutSessions, 'sesión', 'sesiones'),
    plural(s.workoutSets, 'serie', 'series'),
  ].join(', ');
}

export function BackupCard({ onImported }: BackupCardProps) {
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const lock = useRef(false);

  const run = async (kind: 'export' | 'import', task: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(kind);
    setMessage(null);
    try {
      await task();
    } finally {
      lock.current = false;
      setBusy(null);
    }
  };

  const onExport = () =>
    run('export', async () => {
      try {
        const { counts } = await exportBackupToJson();
        setMessage({ kind: 'success', text: `Copia exportada: ${describeSummary(counts)}.` });
      } catch (e) {
        setMessage({
          kind: 'error',
          text: e instanceof Error && e.message ? e.message : 'No se pudo exportar la copia.',
        });
      }
    });

  const applyImport = (picked: Extract<Awaited<ReturnType<typeof pickBackupFile>>, { status: 'picked' }>) => {
    const result = importBackup(picked.backup);
    if (result.status === 'error') {
      setMessage({ kind: 'error', text: result.error });
      return;
    }
    // Recarga de stores y estadísticas (la sesión activa del Workout Player no se toca).
    useExerciseStore.getState().loadExercises();
    useRoutineStore.getState().loadRoutines();
    void useHealthStore.getState().checkStatus();
    onImported?.();
    setMessage({ kind: 'success', text: `Copia importada: ${describeSummary(result.summary)}.` });
  };

  const onImport = () =>
    run('import', async () => {
      const picked = await pickBackupFile();
      if (picked.status === 'canceled') return;
      if (picked.status === 'error') {
        setMessage({ kind: 'error', text: picked.error });
        return;
      }
      Alert.alert(
        'Importar copia de seguridad',
        `El archivo contiene ${describeSummary(picked.summary)}.\n\nLos registros con el mismo id se sobrescribirán. No se borrará nada de lo que ya tienes.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Importar', onPress: () => applyImport(picked) },
        ],
      );
    });

  const disabled = busy !== null;

  return (
    <View testID="profile-backup" className="mt-4 rounded-2xl bg-white p-4 dark:bg-gray-900">
      <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">Copia de seguridad</Text>
      <Text className="mt-1 text-sm text-gray-600 dark:text-gray-400">
        Tus datos solo están en este dispositivo. Exporta una copia para guardarla; al importar, los datos se
        combinan con los actuales y no se borra nada.
      </Text>
      <Pressable
        testID="backup-export-button"
        accessibilityRole="button"
        accessibilityLabel="Exportar datos (JSON)"
        disabled={disabled}
        onPress={() => void onExport()}
        className="mt-3 min-h-14 flex-row items-center justify-center rounded-xl bg-blue-600 active:opacity-70 disabled:opacity-50">
        {busy === 'export' ? <ActivityIndicator color="#fff" /> : null}
        <Text className="ml-2 text-lg font-bold text-white">Exportar datos (JSON)</Text>
      </Pressable>
      <Pressable
        testID="backup-import-button"
        accessibilityRole="button"
        accessibilityLabel="Importar copia (JSON)"
        disabled={disabled}
        onPress={() => void onImport()}
        className="mt-3 min-h-14 flex-row items-center justify-center rounded-xl border-2 border-blue-600 active:opacity-70 disabled:opacity-50 dark:border-blue-400">
        {busy === 'import' ? <ActivityIndicator /> : null}
        <Text className="ml-2 text-lg font-bold text-blue-600 dark:text-blue-400">Importar copia (JSON)</Text>
      </Pressable>
      {message ? (
        <Text
          testID="backup-message"
          accessibilityRole={message.kind === 'error' ? 'alert' : undefined}
          className={
            message.kind === 'error'
              ? 'mt-3 text-sm text-red-700 dark:text-red-300'
              : 'mt-3 text-sm text-green-700 dark:text-green-300'
          }>
          {message.text}
        </Text>
      ) : null}
    </View>
  );
}
