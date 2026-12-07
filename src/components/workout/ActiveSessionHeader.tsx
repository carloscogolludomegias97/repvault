import { Pressable, Text, View } from 'react-native';

import { useNow } from '@/components/workout/useNow';
import { computeElapsedSeconds, formatDuration } from '@/utils/time';

interface ActiveSessionHeaderProps {
  name: string;
  startedAt: number;
  onFinish: () => void;
  onDiscard: () => void;
}

export function ActiveSessionHeader({ name, startedAt, onFinish, onDiscard }: ActiveSessionHeaderProps) {
  const now = useNow(500);
  return (
    <View className="border-b border-gray-200 bg-white px-4 pb-3 pt-3 dark:border-gray-800 dark:bg-gray-900">
      <View className="flex-row items-center justify-between">
        <View className="mr-3 flex-1">
          <Text numberOfLines={1} className="text-lg font-bold text-gray-900 dark:text-gray-100">
            {name}
          </Text>
          <Text
            testID="session-stopwatch"
            accessibilityRole="timer"
            className="text-3xl font-bold text-indigo-700 dark:text-indigo-300">
            {formatDuration(computeElapsedSeconds(startedAt, now))}
          </Text>
        </View>
        <Pressable
          testID="discard-workout-button"
          accessibilityRole="button"
          accessibilityLabel="Descartar entrenamiento"
          onPress={onDiscard}
          className="mr-2 min-h-14 justify-center rounded-xl border border-red-600 px-4 active:opacity-70">
          <Text className="text-base font-bold text-red-600 dark:text-red-400">Descartar</Text>
        </Pressable>
        <Pressable
          testID="finish-workout-button"
          accessibilityRole="button"
          accessibilityLabel="Terminar entrenamiento"
          onPress={onFinish}
          className="min-h-14 justify-center rounded-xl bg-green-600 px-5 active:opacity-70">
          <Text className="text-base font-bold text-white">Terminar</Text>
        </Pressable>
      </View>
    </View>
  );
}
