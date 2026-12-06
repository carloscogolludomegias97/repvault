import { Stack, useRouter } from 'expo-router';

import { ExerciseForm } from '@/components/exercises/ExerciseForm';
import { useExerciseStore } from '@/store/useExerciseStore';

export default function NewExerciseScreen() {
  const router = useRouter();
  const createExercise = useExerciseStore((s) => s.createExercise);

  return (
    <>
      <Stack.Screen options={{ title: 'Nuevo ejercicio' }} />
      <ExerciseForm
        submitLabel="Guardar ejercicio"
        onSubmit={(values) => {
          if (createExercise(values)) router.back();
        }}
      />
    </>
  );
}
