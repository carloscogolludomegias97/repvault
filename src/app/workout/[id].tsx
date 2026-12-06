import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { HealthSyncRow } from '@/components/health/HealthSyncRow';
import { getMuscleGroupLabel } from '@/constants/muscleGroups';
import { deleteWorkoutSession, getWorkoutSessionDetail } from '@/db/repositories/workoutRepository';
import { useHealthStore } from '@/store/useHealthStore';
import { formatNumberInput, formatSessionDate, formatVolumeKg } from '@/utils/format';
import { formatDuration } from '@/utils/time';

export default function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [version, setVersion] = useState(0);
  // Una sincronización en segundo plano (auto-sync) actualiza `lastSyncAt`: se relee la sesión.
  const lastSyncAt = useHealthStore((s) => s.lastSyncAt);
  // `version` fuerza releer la sesión tras sincronizar con Salud.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const detail = useMemo(() => (id ? getWorkoutSessionDetail(id) : undefined), [id, version, lastSyncAt]);

  if (!detail) {
    return (
      <>
        <Stack.Screen options={{ title: 'Sesión' }} />
        <EmptyState testID="workout-not-found" title="Sesión no encontrada" message="Puede que se haya eliminado." />
      </>
    );
  }

  const { session } = detail;

  const confirmDelete = () => {
    Alert.alert('Eliminar sesión', '¿Seguro que quieres eliminar este entrenamiento del historial?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          deleteWorkoutSession(session.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <ScrollView
      testID="workout-detail"
      className="flex-1 bg-gray-100 dark:bg-black"
      contentContainerClassName="p-4 pb-12">
      <Stack.Screen options={{ title: 'Sesión' }} />
      <Text className="text-2xl font-bold text-gray-900 dark:text-gray-100">{session.name}</Text>
      <Text testID="workout-detail-date" className="mt-1 text-base text-gray-600 dark:text-gray-400">
        {formatSessionDate(session.startedAt)}
      </Text>
      <View className="mt-4 flex-row">
        <View className="mr-2 flex-1 rounded-xl bg-white p-3 dark:bg-gray-900">
          <Text className="text-xs font-bold uppercase text-gray-600 dark:text-gray-400">Duración</Text>
          <Text testID="workout-detail-duration" className="text-xl font-bold text-gray-900 dark:text-gray-100">
            {formatDuration(session.durationSeconds ?? 0)}
          </Text>
        </View>
        <View className="flex-1 rounded-xl bg-white p-3 dark:bg-gray-900">
          <Text className="text-xs font-bold uppercase text-gray-600 dark:text-gray-400">Volumen</Text>
          <Text testID="workout-detail-volume" className="text-xl font-bold text-gray-900 dark:text-gray-100">
            {formatVolumeKg(detail.totalVolumeKg)}
          </Text>
        </View>
      </View>
      <HealthSyncRow
        sessionId={session.id}
        synced={session.syncedToHealth}
        onSynced={() => setVersion((v) => v + 1)}
      />
      {session.notes ? (
        <View className="mt-4 rounded-xl bg-white p-4 dark:bg-gray-900">
          <Text className="mb-1 text-xs font-bold uppercase text-gray-600 dark:text-gray-400">Notas</Text>
          <Text testID="workout-detail-notes" className="text-base text-gray-900 dark:text-gray-100">
            {session.notes}
          </Text>
        </View>
      ) : null}

      {detail.exercises.map(({ exercise, sets }) => (
        <View
          key={`${exercise.id}`}
          testID={`workout-detail-exercise-${exercise.id}`}
          className="mt-4 rounded-2xl bg-white p-4 dark:bg-gray-900">
          <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">{exercise.name}</Text>
          <Text className="mb-2 text-sm text-gray-600 dark:text-gray-400">
            {getMuscleGroupLabel(exercise.muscleGroup)}
          </Text>
          {sets.map((s) => (
            <View
              key={s.id}
              testID={`workout-detail-set-${exercise.id}-${s.setNumber}`}
              className="min-h-10 flex-row items-center justify-between">
              <Text className="w-12 text-base font-bold text-gray-700 dark:text-gray-300">{s.setNumber}</Text>
              <Text className="flex-1 text-base text-gray-900 dark:text-gray-100">
                {formatNumberInput(s.weightKg)} kg × {s.reps}
              </Text>
              {s.rpe !== null ? (
                <Text className="text-sm text-gray-600 dark:text-gray-400">RPE {formatNumberInput(s.rpe)}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ))}

      <Pressable
        testID="delete-session-button"
        accessibilityRole="button"
        accessibilityLabel="Eliminar sesión"
        onPress={confirmDelete}
        className="mt-6 min-h-14 items-center justify-center rounded-xl border border-red-600 active:opacity-70">
        <Text className="text-lg font-bold text-red-600 dark:text-red-400">Eliminar sesión</Text>
      </Pressable>
    </ScrollView>
  );
}
