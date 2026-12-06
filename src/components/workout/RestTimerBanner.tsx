import { useEffect } from 'react';
import { Pressable, Text, Vibration, View } from 'react-native';

import { useNow } from '@/components/workout/useNow';
import { computeRemainingSeconds, formatDuration } from '@/utils/time';

interface RestTimerBannerProps {
  /** Epoch ms de fin del descanso. */
  restEndsAt: number;
  /** Duración total del descanso en curso (para la barra de progreso). */
  totalSeconds: number;
  onAddTime: (deltaSeconds: number) => void;
  /** Se llama al pulsar "Saltar". */
  onStop: () => void;
  /** Se llama cuando el descanso que termina en `endsAt` llega a 0. */
  onExpire: (endsAt: number) => void;
}

/** Solo vibra si el fin se observa "en vivo" (no al reabrir la app o volver a la pantalla). */
const VIBRATE_WINDOW_MS = 3000;

export function RestTimerBanner({
  restEndsAt,
  totalSeconds,
  onAddTime,
  onStop,
  onExpire,
}: RestTimerBannerProps) {
  const now = useNow(250);
  const remaining = computeRemainingSeconds(restEndsAt, now);
  const progress = totalSeconds > 0 ? Math.min(1, Math.max(0, remaining / totalSeconds)) : 0;

  useEffect(() => {
    if (remaining <= 0) {
      if (Date.now() - restEndsAt < VIBRATE_WINDOW_MS) Vibration.vibrate(400);
      onExpire(restEndsAt);
    }
  }, [remaining, restEndsAt, onExpire]);

  return (
    <View
      testID="rest-timer-banner"
      accessibilityRole="timer"
      accessibilityLabel={`Descanso, quedan ${remaining} segundos`}
      className="absolute bottom-4 left-4 right-4 rounded-2xl bg-indigo-700 p-4 shadow-lg dark:bg-indigo-600">
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-sm font-semibold uppercase text-indigo-100">Descanso</Text>
          <Text testID="rest-remaining" className="text-4xl font-bold text-white">
            {formatDuration(remaining)}
          </Text>
        </View>
        <View className="flex-row">
          <Pressable
            testID="rest-minus-15"
            accessibilityRole="button"
            accessibilityLabel="Restar 15 segundos"
            onPress={() => onAddTime(-15)}
            className="mr-2 min-h-14 min-w-16 items-center justify-center rounded-xl bg-indigo-500 px-3 active:opacity-70">
            <Text className="text-lg font-bold text-white">-15s</Text>
          </Pressable>
          <Pressable
            testID="rest-plus-15"
            accessibilityRole="button"
            accessibilityLabel="Sumar 15 segundos"
            onPress={() => onAddTime(15)}
            className="mr-2 min-h-14 min-w-16 items-center justify-center rounded-xl bg-indigo-500 px-3 active:opacity-70">
            <Text className="text-lg font-bold text-white">+15s</Text>
          </Pressable>
          <Pressable
            testID="rest-skip"
            accessibilityRole="button"
            accessibilityLabel="Saltar descanso"
            onPress={onStop}
            className="min-h-14 items-center justify-center rounded-xl bg-white px-4 active:opacity-70">
            <Text className="text-lg font-bold text-indigo-800">Saltar</Text>
          </Pressable>
        </View>
      </View>
      <View className="mt-3 h-2 overflow-hidden rounded-full bg-indigo-900">
        <View
          testID="rest-progress"
          style={{ width: `${Math.round(progress * 100)}%` }}
          className="h-2 rounded-full bg-white"
        />
      </View>
    </View>
  );
}
