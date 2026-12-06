import { Pressable, Text, View } from 'react-native';

import { getMuscleGroupLabel } from '@/constants/muscleGroups';
import type { Exercise } from '@/db/schema';

interface ExerciseListItemProps {
  exercise: Exercise;
  onPress: (exercise: Exercise) => void;
}

export function ExerciseListItem({ exercise, onPress }: ExerciseListItemProps) {
  const hasNotes = Boolean(exercise.coachNotes?.trim());
  const group = getMuscleGroupLabel(exercise.muscleGroup);

  return (
    <Pressable
      testID={`exercise-item-${exercise.id}`}
      onPress={() => onPress(exercise)}
      accessibilityRole="button"
      accessibilityLabel={`${exercise.name}, ${group}${hasNotes ? ', con notas de la entrenadora' : ''}`}
      className="mx-4 mb-3 min-h-16 flex-row items-center rounded-2xl bg-white p-4 active:opacity-70 dark:bg-gray-900">
      <View className="flex-1">
        <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">{exercise.name}</Text>
        <View className="mt-1 flex-row flex-wrap items-center">
          <Text className="mr-2 overflow-hidden rounded-md bg-indigo-100 px-2 py-0.5 text-sm font-semibold text-indigo-800 dark:bg-indigo-900 dark:text-indigo-100">
            {group}
          </Text>
          {exercise.equipment ? (
            <Text className="text-sm text-gray-600 dark:text-gray-400">{exercise.equipment}</Text>
          ) : null}
        </View>
      </View>
      {hasNotes ? (
        <View
          testID={`exercise-notes-badge-${exercise.id}`}
          className="ml-3 rounded-full bg-amber-100 px-3 py-1 dark:bg-amber-900">
          <Text className="text-xs font-bold text-amber-900 dark:text-amber-100">Notas</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
