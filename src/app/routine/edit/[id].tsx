import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';

import { EmptyState } from '@/components/EmptyState';
import { RoutineForm } from '@/components/routines/RoutineForm';
import { getRoutineById } from '@/db/repositories/routineRepository';
import { useRoutineStore } from '@/store/useRoutineStore';
import type { RoutineValidationError } from '@/types/routine';

export default function EditRoutineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const updateRoutine = useRoutineStore((s) => s.updateRoutine);
  const clearError = useRoutineStore((s) => s.clearError);
  const [validationError, setValidationError] = useState<RoutineValidationError | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const routine = useMemo(() => (id ? getRoutineById(id) : undefined), [id]);

  if (!routine) {
    return (
      <>
        <Stack.Screen options={{ title: 'Editar rutina' }} />
        <EmptyState testID="routine-not-found" title="Rutina no encontrada" message="Puede que se haya eliminado." />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Editar rutina' }} />
      <RoutineForm
        key={routine.id}
        initialValues={routine}
        submitLabel="Guardar cambios"
        validationError={validationError}
        errorMessage={message}
        onSubmit={(input) => {
          clearError();
          if (updateRoutine(routine.id, input)) {
            router.back();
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
