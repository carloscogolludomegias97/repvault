import { memo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { SetRow } from '@/components/workout/SetRow';
import { getMuscleGroupLabel } from '@/constants/muscleGroups';
import { formatRestSeconds } from '@/utils/format';
import type { ActiveExercise, ActiveSetPatch, LastPerformance } from '@/types/workout';

interface SessionExerciseCardProps {
  exercise: ActiveExercise;
  previous: LastPerformance | null | undefined;
  onUpdateSet: (exerciseId: string, index: number, patch: ActiveSetPatch) => void;
  onToggleSet: (exerciseId: string, index: number) => boolean;
  onRemoveSet: (exerciseId: string, index: number) => void;
  onAddSet: (exerciseId: string) => void;
  onRemoveExercise: (exerciseId: string) => void;
}

function SessionExerciseCardComponent({
  exercise,
  previous,
  onUpdateSet,
  onToggleSet,
  onRemoveSet,
  onAddSet,
  onRemoveExercise,
}: SessionExerciseCardProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const notes = exercise.coachNotes?.trim();
  const id = exercise.exerciseId;
  const target = exercise.target;

  const confirmRemove = () => {
    Alert.alert('Quitar ejercicio', `¿Quitar "${exercise.name}" del entrenamiento? Se perderán sus series.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => onRemoveExercise(id) },
    ]);
  };

  return (
    <View testID={`session-exercise-${id}`} className="mx-4 mb-4 rounded-2xl bg-white p-4 dark:bg-gray-900">
      <View className="flex-row items-start justify-between">
        <View className="mr-2 flex-1">
          <Text className="text-xl font-bold text-gray-900 dark:text-gray-100">{exercise.name}</Text>
          <Text className="mt-1 self-start overflow-hidden rounded-md bg-indigo-100 px-2 py-0.5 text-sm font-semibold text-indigo-800 dark:bg-indigo-900 dark:text-indigo-100">
            {getMuscleGroupLabel(exercise.muscleGroup)}
          </Text>
        </View>
        <Pressable
          testID={`remove-exercise-${id}`}
          accessibilityRole="button"
          accessibilityLabel={`Quitar ${exercise.name}`}
          onPress={confirmRemove}
          className="min-h-12 min-w-12 items-center justify-center rounded-xl active:opacity-70">
          <Text className="text-base font-semibold text-red-600 dark:text-red-400">Quitar</Text>
        </Pressable>
      </View>

      {target ? (
        <View className="mt-2">
          <Text
            testID={`exercise-target-${id}`}
            className="text-sm font-semibold text-gray-600 dark:text-gray-400">
            {`Meta: ${target.sets} × ${target.reps} reps · ${
              target.restSeconds > 0 ? `Descanso ${formatRestSeconds(target.restSeconds)}` : formatRestSeconds(0)
            }`}
          </Text>
          {target.notes ? (
            <Text
              testID={`exercise-target-notes-${id}`}
              className="mt-1 text-sm text-gray-800 dark:text-gray-200">
              {target.notes}
            </Text>
          ) : null}
        </View>
      ) : null}

      {notes ? (
        <View className="mt-3">
          <Pressable
            testID={`coach-notes-toggle-${id}`}
            accessibilityRole="button"
            accessibilityLabel={notesOpen ? 'Ocultar notas de la entrenadora' : 'Ver notas de la entrenadora'}
            accessibilityState={{ expanded: notesOpen }}
            onPress={() => setNotesOpen((v) => !v)}
            className="min-h-12 justify-center rounded-xl bg-amber-100 px-4 active:opacity-70 dark:bg-amber-900">
            <Text className="text-base font-bold text-amber-900 dark:text-amber-100">
              {notesOpen ? 'Ocultar notas de la entrenadora' : 'Ver notas de la entrenadora'}
            </Text>
          </Pressable>
          {notesOpen ? (
            <Text
              testID={`coach-notes-${id}`}
              className="mt-2 rounded-xl bg-amber-50 p-3 text-base text-gray-900 dark:bg-amber-950 dark:text-gray-100">
              {notes}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View className="mb-1 mt-4 flex-row items-center px-2">
        <Text className="w-9" />
        <Text className="w-6" />
        <Text className="mx-2 w-20 text-center text-xs font-bold uppercase text-gray-600 dark:text-gray-400">
          Anterior
        </Text>
        <Text className="mr-2 w-20 text-center text-xs font-bold uppercase text-gray-600 dark:text-gray-400">Kg</Text>
        <Text className="mr-2 w-20 text-center text-xs font-bold uppercase text-gray-600 dark:text-gray-400">Reps</Text>
      </View>

      {exercise.sets.map((set, index) => (
        <SetRow
          key={set.id}
          exerciseId={id}
          index={index}
          set={set}
          previous={previous?.sets[index]}
          targetReps={target?.reps}
          onUpdate={onUpdateSet}
          onToggle={onToggleSet}
          onRemove={onRemoveSet}
        />
      ))}

      <Pressable
        testID={`add-set-${id}`}
        accessibilityRole="button"
        accessibilityLabel={`Añadir serie a ${exercise.name}`}
        onPress={() => onAddSet(id)}
        className="mt-2 min-h-14 items-center justify-center rounded-xl border border-indigo-600 active:opacity-70">
        <Text className="text-lg font-bold text-indigo-700 dark:text-indigo-300">+ Añadir serie</Text>
      </Pressable>
    </View>
  );
}

export const SessionExerciseCard = memo(SessionExerciseCardComponent);
