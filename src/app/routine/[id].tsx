import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { useStartRoutine } from '@/components/routines/useStartRoutine';
import { getMuscleGroupLabel } from '@/constants/muscleGroups';
import { getRoutineById } from '@/db/repositories/routineRepository';
import { useRoutineStore } from '@/store/useRoutineStore';
import { useWorkoutStore } from '@/store/useWorkoutStore';
import type { RoutineDetail, RoutineExerciseDetail } from '@/types/routine';
import { formatRoutineTarget } from '@/utils/format';

function ExerciseRow({ item, index }: { item: RoutineExerciseDetail; index: number }) {
  const [open, setOpen] = useState(false);
  const coachNotes = item.exercise.coachNotes?.trim();
  return (
    <View testID={`routine-exercise-${index}`} className="mb-3 rounded-2xl bg-white p-4 dark:bg-gray-900">
      <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">
        {index + 1}. {item.exercise.name}
      </Text>
      <Text className="text-sm text-gray-600 dark:text-gray-400">{getMuscleGroupLabel(item.exercise.muscleGroup)}</Text>
      <Text testID={`routine-exercise-target-${index}`} className="mt-2 text-base font-semibold text-indigo-800 dark:text-indigo-200">
        {formatRoutineTarget(item.targetSets, item.targetReps, item.restSeconds)}
      </Text>
      {item.notes ? (
        <Text
          testID={`routine-exercise-notes-${index}`}
          className="mt-2 text-base text-gray-900 dark:text-gray-100">
          {item.notes}
        </Text>
      ) : null}
      {coachNotes ? (
        <View className="mt-3">
          <Pressable
            testID={`routine-coach-notes-toggle-${index}`}
            accessibilityRole="button"
            accessibilityLabel={open ? 'Ocultar notas de la entrenadora' : 'Ver notas de la entrenadora'}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((v) => !v)}
            className="min-h-12 justify-center rounded-xl bg-amber-100 px-4 active:opacity-70 dark:bg-amber-900">
            <Text className="text-base font-bold text-amber-900 dark:text-amber-100">
              {open ? 'Ocultar notas de la entrenadora' : 'Ver notas de la entrenadora'}
            </Text>
          </Pressable>
          {open ? (
            <Text
              testID={`routine-coach-notes-${index}`}
              className="mt-2 rounded-xl bg-amber-50 p-3 text-base text-gray-900 dark:bg-amber-950 dark:text-gray-100">
              {coachNotes}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default function RoutineDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const startRoutine = useStartRoutine();
  const deleteRoutine = useRoutineStore((s) => s.deleteRoutine);
  const duplicateRoutine = useRoutineStore((s) => s.duplicateRoutine);
  const clearError = useRoutineStore((s) => s.clearError);
  // Lectura síncrona inicial: evita pintar "Rutina no encontrada" en el primer frame
  // (useFocusEffect corre después del primer render). El foco la refresca al volver de editar.
  const [routine, setRoutine] = useState<RoutineDetail | undefined>(() =>
    id ? getRoutineById(id) : undefined,
  );
  const [message, setMessage] = useState<string | null>(null);
  const duplicatedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setRoutine(id ? getRoutineById(id) : undefined);
    }, [id]),
  );

  if (!routine) {
    return (
      <>
        <Stack.Screen options={{ title: 'Rutina' }} />
        <EmptyState testID="routine-not-found" title="Rutina no encontrada" message="Puede que se haya eliminado." />
      </>
    );
  }

  const confirmDelete = () => {
    if (useWorkoutStore.getState().activeSession?.routineId === routine.id) {
      setMessage('Termina o descarta el entrenamiento en curso');
      return;
    }
    Alert.alert('Eliminar rutina', `¿Seguro que quieres eliminar "${routine.name}"? El historial se conserva.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          clearError();
          if (deleteRoutine(routine.id)) {
            router.back();
            return;
          }
          setMessage(useRoutineStore.getState().error ?? 'No se pudo eliminar la rutina.');
          clearError();
        },
      },
    ]);
  };

  const duplicate = () => {
    // Evita dos copias por doble toque antes de que la navegación desmonte la pantalla.
    if (duplicatedRef.current) return;
    clearError();
    const copy = duplicateRoutine(routine.id);
    if (copy) {
      duplicatedRef.current = true;
      router.replace({ pathname: '/routine/[id]', params: { id: copy.id } });
      return;
    }
    setMessage(useRoutineStore.getState().error ?? 'No se pudo duplicar la rutina.');
    clearError();
  };

  return (
    <>
      <Stack.Screen options={{ title: routine.name }} />
      <ScrollView testID="routine-detail" className="flex-1 bg-gray-100 dark:bg-black" contentContainerClassName="p-4 pb-12">
        <View className="mb-1 flex-row flex-wrap items-center">
          <Text className="mr-2 text-2xl font-bold text-gray-900 dark:text-gray-100">{routine.name}</Text>
          {routine.isFromCoach ? (
            <Text
              testID="routine-detail-coach-badge"
              className="overflow-hidden rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-900 dark:text-amber-100">
              Entrenadora
            </Text>
          ) : null}
        </View>
        {routine.description ? (
          <Text testID="routine-detail-description" className="mb-2 text-base text-gray-700 dark:text-gray-300">
            {routine.description}
          </Text>
        ) : null}

        <Pressable
          testID="routine-start-button"
          accessibilityRole="button"
          accessibilityLabel="Iniciar entrenamiento"
          onPress={() => startRoutine(routine.id)}
          className="mb-4 mt-3 min-h-16 items-center justify-center rounded-2xl bg-indigo-600 active:bg-indigo-700">
          <Text className="text-xl font-bold text-white">Iniciar entrenamiento</Text>
        </Pressable>

        {routine.exercises.map((item, index) => (
          <ExerciseRow key={item.id} item={item} index={index} />
        ))}

        {message ? (
          <Text
            testID="routine-action-error"
            accessibilityRole="alert"
            className="mt-2 overflow-hidden rounded-xl bg-red-100 p-4 text-base text-red-900 dark:bg-red-950 dark:text-red-100">
            {message}
          </Text>
        ) : null}

        <Pressable
          testID="routine-edit-button"
          accessibilityRole="button"
          accessibilityLabel="Editar rutina"
          onPress={() => router.push({ pathname: '/routine/edit/[id]', params: { id: routine.id } })}
          className="mt-4 min-h-14 items-center justify-center rounded-xl border border-indigo-600 active:opacity-70">
          <Text className="text-lg font-bold text-indigo-700 dark:text-indigo-300">Editar</Text>
        </Pressable>
        <Pressable
          testID="routine-duplicate-button"
          accessibilityRole="button"
          accessibilityLabel="Duplicar como propia"
          onPress={duplicate}
          className="mt-3 min-h-14 items-center justify-center rounded-xl border border-indigo-600 active:opacity-70">
          <Text className="text-lg font-bold text-indigo-700 dark:text-indigo-300">Duplicar como propia</Text>
        </Pressable>
        <Pressable
          testID="routine-delete-button"
          accessibilityRole="button"
          accessibilityLabel="Eliminar rutina"
          onPress={confirmDelete}
          className="mt-3 min-h-14 items-center justify-center rounded-xl border border-red-600 active:opacity-70">
          <Text className="text-lg font-bold text-red-600 dark:text-red-400">Eliminar</Text>
        </Pressable>
      </ScrollView>
    </>
  );
}
