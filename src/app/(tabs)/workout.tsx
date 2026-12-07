import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { useNow } from '@/components/workout/useNow';
import { getWorkoutHistory } from '@/db/repositories/workoutRepository';
import { useWorkoutStore } from '@/store/useWorkoutStore';
import type { WorkoutHistoryItem } from '@/types/workout';
import { formatSessionDate, formatVolumeKg } from '@/utils/format';
import { computeElapsedSeconds, formatDuration } from '@/utils/time';

function ResumeButton({ name, startedAt, onPress }: { name: string; startedAt: number; onPress: () => void }) {
  const now = useNow(500);
  return (
    <Pressable
      testID="resume-workout-button"
      accessibilityRole="button"
      accessibilityLabel={`Continuar entrenamiento en curso: ${name}`}
      onPress={onPress}
      className="min-h-20 justify-center rounded-2xl bg-green-600 p-5 active:bg-green-700">
      <Text className="text-xl font-bold text-white">Continuar entrenamiento en curso</Text>
      <Text className="mt-1 text-base text-green-50">
        {name} · <Text testID="resume-elapsed">{formatDuration(computeElapsedSeconds(startedAt, now))}</Text>
      </Text>
    </Pressable>
  );
}

function HistoryCard({ item, onPress }: { item: WorkoutHistoryItem; onPress: (id: string) => void }) {
  return (
    <Pressable
      testID={`workout-history-item-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${formatSessionDate(item.startedAt)}`}
      onPress={() => onPress(item.id)}
      className="mb-3 min-h-16 rounded-2xl bg-white p-4 active:opacity-70 dark:bg-gray-900">
      <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">{item.name}</Text>
      <Text className="text-sm text-gray-600 dark:text-gray-400">{formatSessionDate(item.startedAt)}</Text>
      <View className="mt-2 flex-row flex-wrap">
        <Text className="mr-4 text-base text-gray-900 dark:text-gray-100">{formatDuration(item.durationSeconds)}</Text>
        <Text className="mr-4 text-base text-gray-900 dark:text-gray-100">{formatVolumeKg(item.totalVolumeKg)}</Text>
        <Text className="text-base text-gray-600 dark:text-gray-400">
          {item.exerciseCount} {item.exerciseCount === 1 ? 'ejercicio' : 'ejercicios'} · {item.setCount}{' '}
          {item.setCount === 1 ? 'serie' : 'series'}
        </Text>
      </View>
    </Pressable>
  );
}

export default function EntrenarScreen() {
  const router = useRouter();
  const activeSession = useWorkoutStore((s) => s.activeSession);
  const startSession = useWorkoutStore((s) => s.startSession);
  const [history, setHistory] = useState<WorkoutHistoryItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      try {
        setHistory(getWorkoutHistory({ limit: 20 }));
        setLoadError(null);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'No se pudo cargar el historial.');
      }
    }, []),
  );

  // navigate (no push): un doble toque no apila dos pantallas de entrenamiento activo.
  const openActive = () => router.navigate('/workout/active');
  const startNew = () => {
    startSession();
    openActive();
  };
  const openDetail = useCallback(
    (id: string) => router.push({ pathname: '/workout/[id]', params: { id } }),
    [router],
  );

  return (
    <ScrollView
      testID="workout-history-list"
      className="flex-1 bg-gray-100 dark:bg-black"
      contentContainerClassName="p-4 pb-12">
      {activeSession ? (
        <ResumeButton name={activeSession.name} startedAt={activeSession.startedAt} onPress={openActive} />
      ) : (
        <Pressable
          testID="start-workout-button"
          accessibilityRole="button"
          accessibilityLabel="Iniciar entrenamiento libre"
          onPress={startNew}
          className="min-h-20 items-center justify-center rounded-2xl bg-indigo-600 p-5 active:bg-indigo-700">
          <Text className="text-xl font-bold text-white">Iniciar entrenamiento libre</Text>
        </Pressable>
      )}

      <Text className="mb-3 mt-8 text-sm font-bold uppercase text-gray-700 dark:text-gray-300">
        Historial reciente
      </Text>
      {loadError ? (
        <Text className="mb-3 overflow-hidden rounded-xl bg-red-100 p-4 text-base text-red-900 dark:bg-red-950 dark:text-red-100">
          {loadError}
        </Text>
      ) : null}
      {history.length === 0 && !loadError ? (
        <EmptyState
          testID="workout-history-empty"
          title="Aún no hay entrenamientos"
          message="Cuando termines un entrenamiento aparecerá aquí."
        />
      ) : (
        history.map((item) => <HistoryCard key={item.id} item={item} onPress={openDetail} />)
      )}
    </ScrollView>
  );
}
