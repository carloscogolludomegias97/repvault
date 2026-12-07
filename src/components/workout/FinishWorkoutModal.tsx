import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { formatVolumeKg } from '@/utils/format';
import { formatDuration } from '@/utils/time';
import type { ActiveSessionSummary } from '@/utils/workout';

interface FinishWorkoutModalProps {
  visible: boolean;
  durationSeconds: number;
  summary: ActiveSessionSummary;
  error: string | null;
  isSaving: boolean;
  onCancel: () => void;
  onConfirm: (notes: string) => void;
}

function Stat({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View className="w-1/2 p-2">
      <View className="rounded-xl bg-gray-100 p-3 dark:bg-gray-800">
        <Text className="text-xs font-bold uppercase text-gray-600 dark:text-gray-400">{label}</Text>
        <Text testID={testID} className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          {value}
        </Text>
      </View>
    </View>
  );
}

export function FinishWorkoutModal({
  visible,
  durationSeconds,
  summary,
  error,
  isSaving,
  onCancel,
  onConfirm,
}: FinishWorkoutModalProps) {
  const [notes, setNotes] = useState('');

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <View className="flex-1 justify-end bg-black/50">
        <ScrollView
          testID="finish-workout-modal"
          className="max-h-[90%] rounded-t-3xl bg-white dark:bg-gray-900"
          contentContainerClassName="p-5 pb-10"
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets>
          <Text className="mb-3 text-2xl font-bold text-gray-900 dark:text-gray-100">Terminar entrenamiento</Text>
          <View className="-m-2 mb-2 flex-row flex-wrap">
            <Stat testID="finish-duration" label="Duración" value={formatDuration(durationSeconds)} />
            <Stat testID="finish-exercises" label="Ejercicios" value={String(summary.exerciseCount)} />
            <Stat testID="finish-sets" label="Series" value={String(summary.completedSets)} />
            <Stat testID="finish-volume" label="Volumen" value={formatVolumeKg(summary.totalVolumeKg)} />
          </View>
          <Text className="mb-2 mt-3 text-sm font-bold uppercase text-gray-700 dark:text-gray-300">Notas</Text>
          <TextInput
            testID="finish-notes-input"
            accessibilityLabel="Notas del entrenamiento"
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder="¿Cómo ha ido la sesión?"
            placeholderTextColor="#9ca3af"
            className="min-h-24 rounded-xl border border-gray-300 bg-white px-4 py-3 text-base text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            style={{ textAlignVertical: 'top' }}
          />
          {error ? (
            <Text
              testID="finish-error"
              accessibilityRole="alert"
              className="mt-4 overflow-hidden rounded-xl bg-red-100 p-4 text-base text-red-900 dark:bg-red-950 dark:text-red-100">
              {error}
            </Text>
          ) : null}
          <Pressable
            testID="confirm-finish-button"
            accessibilityRole="button"
            accessibilityLabel="Guardar y terminar"
            disabled={isSaving}
            onPress={() => onConfirm(notes)}
            className={`mt-5 min-h-14 items-center justify-center rounded-xl bg-green-600 active:opacity-70 ${
              isSaving ? 'opacity-50' : ''
            }`}>
            <Text className="text-lg font-bold text-white">{isSaving ? 'Guardando...' : 'Guardar y terminar'}</Text>
          </Pressable>
          <Pressable
            testID="cancel-finish-button"
            accessibilityRole="button"
            accessibilityLabel="Seguir entrenando"
            onPress={onCancel}
            className="mt-3 min-h-14 items-center justify-center rounded-xl border border-gray-400 active:opacity-70">
            <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">Seguir entrenando</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
