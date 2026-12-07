import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { getMuscleGroupLabel } from '@/constants/muscleGroups';
import type { RoutineSummary } from '@/types/routine';

interface RoutineCardProps {
  routine: RoutineSummary;
  onPress: (routine: RoutineSummary) => void;
  onTrain: (routine: RoutineSummary) => void;
}

function RoutineCardComponent({ routine, onPress, onTrain }: RoutineCardProps) {
  const count = routine.exerciseCount;
  const countLabel = `${count} ${count === 1 ? 'ejercicio' : 'ejercicios'}`;
  const groups = routine.muscleGroups.map(getMuscleGroupLabel).join(' · ');

  return (
    <View testID={`routine-item-${routine.id}`} className="mx-4 mb-3 rounded-2xl bg-white p-4 dark:bg-gray-900">
      <Pressable
        onPress={() => onPress(routine)}
        accessibilityRole="button"
        accessibilityLabel={`${routine.name}, ${countLabel}${routine.isFromCoach ? ', de la entrenadora' : ''}`}
        className="min-h-14 active:opacity-70">
        <View className="flex-row flex-wrap items-center">
          <Text className="mr-2 text-lg font-bold text-gray-900 dark:text-gray-100">{routine.name}</Text>
          {routine.isFromCoach ? (
            <Text
              testID={`routine-coach-badge-${routine.id}`}
              className="overflow-hidden rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-900 dark:text-amber-100">
              Entrenadora
            </Text>
          ) : null}
        </View>
        <Text className="mt-1 text-base text-gray-700 dark:text-gray-300">{countLabel}</Text>
        {groups ? <Text className="text-sm text-gray-600 dark:text-gray-400">{groups}</Text> : null}
      </Pressable>
      <Pressable
        testID={`routine-train-${routine.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Entrenar ${routine.name}`}
        onPress={() => onTrain(routine)}
        className="mt-3 min-h-14 items-center justify-center rounded-xl bg-indigo-600 active:bg-indigo-700">
        <Text className="text-lg font-bold text-white">Entrenar</Text>
      </Pressable>
    </View>
  );
}

export const RoutineCard = memo(RoutineCardComponent);
