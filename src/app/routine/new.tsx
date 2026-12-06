import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';

import { RoutineForm } from '@/components/routines/RoutineForm';
import { useRoutineStore } from '@/store/useRoutineStore';
import type { RoutineValidationError } from '@/types/routine';

export default function NewRoutineScreen() {
  const router = useRouter();
  const createRoutine = useRoutineStore((s) => s.createRoutine);
  const clearError = useRoutineStore((s) => s.clearError);
  const [validationError, setValidationError] = useState<RoutineValidationError | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <>
      <Stack.Screen options={{ title: 'Nueva rutina' }} />
      <RoutineForm
        submitLabel="Guardar rutina"
        validationError={validationError}
        errorMessage={message}
        onSubmit={(input) => {
          clearError();
          const created = createRoutine(input);
          if (created) {
            router.replace({ pathname: '/routine/[id]', params: { id: created.id } });
            return true;
          }
          const { error, lastValidationError } = useRoutineStore.getState();
          setValidationError(lastValidationError);
          setMessage(error ?? 'No se pudo guardar la rutina.');
          clearError();
          return false;
        }}
      />
    </>
  );
}
