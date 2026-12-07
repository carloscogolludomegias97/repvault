import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Alert } from 'react-native';

import { getRoutineById } from '@/db/repositories/routineRepository';
import { useWorkoutStore } from '@/store/useWorkoutStore';

/**
 * Devuelve `start(routineId)`: carga la rutina e inicia el entrenamiento; si ya hay una sesión
 * activa pregunta (Continuar / Descartar y empezar / Cancelar).
 */
export function useStartRoutine(): (routineId: string) => void {
  const router = useRouter();

  return useCallback(
    (routineId: string) => {
      const routine = getRoutineById(routineId);
      if (!routine) {
        Alert.alert('Rutina no encontrada', 'Puede que se haya eliminado.');
        return;
      }
      if (routine.exercises.length === 0) {
        Alert.alert('Rutina vacía', 'Añade ejercicios a la rutina antes de entrenar.');
        return;
      }
      const { activeSession, discardSession, startSessionFromRoutine } = useWorkoutStore.getState();
      // navigate (no push): un doble toque no apila dos pantallas de entrenamiento.
      const open = () => router.navigate('/workout/active');
      // La sesión en curso ya es de esta rutina (p. ej. doble toque en "Entrenar"): continuar sin preguntar.
      if (activeSession?.routineId === routine.id) {
        open();
        return;
      }
      if (!activeSession) {
        startSessionFromRoutine(routine);
        open();
        return;
      }
      Alert.alert('Ya hay un entrenamiento en curso', `Tienes "${activeSession.name}" sin terminar.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Continuar', onPress: open },
        {
          text: 'Descartar y empezar',
          style: 'destructive',
          onPress: () => {
            discardSession();
            startSessionFromRoutine(routine);
            open();
          },
        },
      ]);
    },
    [router],
  );
}
