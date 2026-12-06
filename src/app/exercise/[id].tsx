import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { ExerciseForm } from '@/components/exercises/ExerciseForm';
import { getExerciseById } from '@/db/repositories/exerciseRepository';
import { countRoutinesUsingExercise } from '@/db/repositories/routineRepository';
import { useExerciseStore } from '@/store/useExerciseStore';
import { useWorkoutStore } from '@/store/useWorkoutStore';

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const updateExercise = useExerciseStore((s) => s.updateExercise);
  const deleteExercise = useExerciseStore((s) => s.deleteExercise);
  const clearError = useExerciseStore((s) => s.clearError);
  const [message, setMessage] = useState<string | null>(null);

  const exercise = useMemo(() => (id ? getExerciseById(id) : undefined), [id]);

  if (!exercise) {
    return (
      <>
        <Stack.Screen options={{ title: 'Ejercicio' }} />
        <EmptyState testID="exercise-not-found" title="Ejercicio no encontrado" message="Puede que se haya eliminado." />
      </>
    );
  }

  const confirmDelete = () => {
    const inActiveSession = useWorkoutStore
      .getState()
      .activeSession?.exercises.some((e) => e.exerciseId === exercise.id);
    if (inActiveSession) {
      setMessage(
        'Este ejercicio está en tu entrenamiento en curso. Termínalo o quítalo del entrenamiento antes de eliminarlo.',
      );
      return;
    }
    let routineCount = 0;
    try {
      routineCount = countRoutinesUsingExercise(exercise.id);
    } catch {
      // Si falla el recuento se pide la confirmación genérica.
    }
    const routineNote =
      routineCount > 0
        ? ` Se quitará de ${routineCount} ${routineCount === 1 ? 'rutina' : 'rutinas'}.`
        : '';
    Alert.alert('Eliminar ejercicio', `¿Seguro que quieres eliminar "${exercise.name}"?${routineNote}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          clearError();
          if (deleteExercise(exercise.id)) {
            router.back();
            return;
          }
          const err = useExerciseStore.getState().error;
          setMessage(err ?? 'No se pudo eliminar el ejercicio.');
          clearError();
        },
      },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Editar ejercicio' }} />
      <ExerciseForm
        key={exercise.id}
        initialValues={exercise}
        submitLabel="Guardar cambios"
        onSubmit={(values) => {
          clearError();
          if (updateExercise(exercise.id, values)) {
            router.back();
            return true;
          }
          // Sin error en el store significa que el ejercicio ya no existe.
          setMessage(useExerciseStore.getState().error ?? 'No se pudo guardar: puede que se haya eliminado.');
          clearError();
          return false;
        }}>
        {message ? (
          <Text
            testID="exercise-action-error"
            accessibilityRole="alert"
            className="mt-4 overflow-hidden rounded-xl bg-red-100 p-4 text-base text-red-900 dark:bg-red-950 dark:text-red-100">
            {message}
          </Text>
        ) : null}
        <Pressable
          testID="delete-exercise-button"
          accessibilityRole="button"
          accessibilityLabel="Eliminar ejercicio"
          onPress={confirmDelete}
          className="mt-4 min-h-14 items-center justify-center rounded-xl border border-red-600 active:opacity-70">
          <Text className="text-lg font-bold text-red-600 dark:text-red-400">Eliminar ejercicio</Text>
        </Pressable>
      </ExerciseForm>
    </>
  );
}
