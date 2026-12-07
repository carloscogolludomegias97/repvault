import { Redirect, Stack, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { ActiveSessionHeader } from '@/components/workout/ActiveSessionHeader';
import { ExercisePickerModal } from '@/components/workout/ExercisePickerModal';
import { FinishWorkoutModal } from '@/components/workout/FinishWorkoutModal';
import { RestTimerBanner } from '@/components/workout/RestTimerBanner';
import { SessionExerciseCard } from '@/components/workout/SessionExerciseCard';
import { useWorkoutStore } from '@/store/useWorkoutStore';
import { computeElapsedSeconds } from '@/utils/time';
import { summarizeActiveSession } from '@/utils/workout';

export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const session = useWorkoutStore((s) => s.activeSession);
  const previousPerformance = useWorkoutStore((s) => s.previousPerformance);
  const restEndsAt = useWorkoutStore((s) => s.restEndsAt);
  const restTimerSeconds = useWorkoutStore((s) => s.restTimerSeconds);
  const isRestTimerRunning = useWorkoutStore((s) => s.isRestTimerRunning);
  const isSaving = useWorkoutStore((s) => s.isSaving);
  const error = useWorkoutStore((s) => s.error);

  const addExerciseToSession = useWorkoutStore((s) => s.addExerciseToSession);
  const removeExerciseFromSession = useWorkoutStore((s) => s.removeExerciseFromSession);
  const addSet = useWorkoutStore((s) => s.addSet);
  const updateSet = useWorkoutStore((s) => s.updateSet);
  const toggleSetCompleted = useWorkoutStore((s) => s.toggleSetCompleted);
  const removeSet = useWorkoutStore((s) => s.removeSet);
  const finishSession = useWorkoutStore((s) => s.finishSession);
  const discardSession = useWorkoutStore((s) => s.discardSession);
  const addRestTime = useWorkoutStore((s) => s.addRestTime);
  const stopRestTimer = useWorkoutStore((s) => s.stopRestTimer);
  const clearError = useWorkoutStore((s) => s.clearError);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishNow, setFinishNow] = useState(0);
  // Evita que el <Redirect> se dispare al limpiar la sesión mientras navegamos nosotros.
  const [leaving, setLeaving] = useState(false);

  const addedIds = useMemo(
    () => new Set((session?.exercises ?? []).map((e) => e.exerciseId)),
    [session?.exercises],
  );
  const summary = useMemo(
    () => (session && finishOpen ? summarizeActiveSession(session) : null),
    [session, finishOpen],
  );

  const openFinish = useCallback(() => {
    clearError();
    setFinishNow(Date.now());
    setFinishOpen(true);
  }, [clearError]);

  const confirmDiscard = useCallback(() => {
    Alert.alert('Descartar entrenamiento', 'Se perderán todas las series de este entrenamiento. ¿Descartar?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          discardSession();
          // dismissTo vuelve a la instancia existente de (tabs). `replace` crearía una segunda
          // instancia de (tabs) encima de la original (gesto/atrás revelaría la primera).
          router.dismissTo('/workout');
        },
      },
    ]);
  }, [discardSession, router]);

  // Fin natural del descanso: solo detiene el descanso que expiró. Si entre el render y el
  // efecto se arrancó otro (serie completada justo a 0), no lo cancela.
  const expireRest = useCallback(
    (endsAt: number) => {
      if (useWorkoutStore.getState().restEndsAt === endsAt) stopRestTimer();
    },
    [stopRestTimer],
  );

  const confirmFinish = useCallback(
    (notes: string) => {
      setLeaving(true);
      const id = finishSession(notes);
      if (!id) {
        setLeaving(false);
        return;
      }
      setFinishOpen(false);
      router.replace({ pathname: '/workout/[id]', params: { id } });
    },
    [finishSession, router],
  );

  if (!session) {
    return leaving ? null : <Redirect href="/workout" />;
  }

  return (
    <View className="flex-1 bg-gray-100 dark:bg-black">
      {/* Sin swipe-back (salidas accidentales), pero con botón atrás: minimiza el entrenamiento
          (la sesión sigue persistida y se retoma desde la pestaña Entrenar). Ocultarlo dejaría
          la pantalla sin salida en iOS salvo terminar o descartar. */}
      <Stack.Screen options={{ title: 'Entrenamiento', gestureEnabled: false }} />
      <ActiveSessionHeader
        name={session.name}
        startedAt={session.startedAt}
        onFinish={openFinish}
        onDiscard={confirmDiscard}
      />
      <ScrollView
        testID="active-workout-scroll"
        contentContainerClassName="pt-4"
        contentContainerStyle={{ paddingBottom: isRestTimerRunning ? 160 : 48 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive">
        {session.exercises.length === 0 ? (
          <Text
            testID="session-empty"
            className="mx-4 mb-4 text-center text-base text-gray-600 dark:text-gray-400">
            Añade tu primer ejercicio para empezar a registrar series.
          </Text>
        ) : null}
        {session.exercises.map((exercise) => (
          <SessionExerciseCard
            key={exercise.exerciseId}
            exercise={exercise}
            previous={previousPerformance[exercise.exerciseId]}
            onUpdateSet={updateSet}
            onToggleSet={toggleSetCompleted}
            onRemoveSet={removeSet}
            onAddSet={addSet}
            onRemoveExercise={removeExerciseFromSession}
          />
        ))}
        <Pressable
          testID="add-exercise-to-session-button"
          accessibilityRole="button"
          accessibilityLabel="Añadir ejercicio"
          onPress={() => setPickerOpen(true)}
          className="mx-4 min-h-14 items-center justify-center rounded-xl bg-indigo-600 active:bg-indigo-700">
          <Text className="text-lg font-bold text-white">Añadir ejercicio</Text>
        </Pressable>
      </ScrollView>

      {isRestTimerRunning && restEndsAt !== null ? (
        <RestTimerBanner
          restEndsAt={restEndsAt}
          totalSeconds={restTimerSeconds}
          onAddTime={addRestTime}
          onStop={stopRestTimer}
          onExpire={expireRest}
        />
      ) : null}

      <ExercisePickerModal
        visible={pickerOpen}
        addedIds={addedIds}
        onSelect={addExerciseToSession}
        onClose={() => setPickerOpen(false)}
      />
      {summary ? (
        <FinishWorkoutModal
          visible={finishOpen}
          durationSeconds={computeElapsedSeconds(session.startedAt, finishNow)}
          summary={summary}
          error={error}
          isSaving={isSaving}
          onCancel={() => {
            clearError();
            setFinishOpen(false);
          }}
          onConfirm={confirmFinish}
        />
      ) : null}
    </View>
  );
}
