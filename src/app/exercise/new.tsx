import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { ExerciseForm } from '@/components/exercises/ExerciseForm';
import { useExerciseStore } from '@/store/useExerciseStore';

export default function NewExerciseScreen() {
  const router = useRouter();
  const createExercise = useExerciseStore((s) => s.createExercise);
  const clearError = useExerciseStore((s) => s.clearError);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <>
      <Stack.Screen options={{ title: 'Nuevo ejercicio' }} />
      <ExerciseForm
        submitLabel="Guardar ejercicio"
        onSubmit={(values) => {
          clearError();
          if (createExercise(values)) {
            router.back();
            return true;
          }
          // El store es compartido: se muestra el error aquí y se limpia para que no
          // aparezca después en la lista.
          setMessage(useExerciseStore.getState().error ?? 'No se pudo guardar el ejercicio.');
          clearError();
          return false;
        }}>
        {message ? (
          <Text
            testID="exercise-save-error"
            accessibilityRole="alert"
            className="mt-4 overflow-hidden rounded-xl bg-red-100 p-4 text-base text-red-900 dark:bg-red-950 dark:text-red-100">
            {message}
          </Text>
        ) : null}
      </ExerciseForm>
    </>
  );
}
