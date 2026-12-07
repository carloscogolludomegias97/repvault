import { memo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import {
  formatNumberInput,
  formatSetReference,
  parseDecimalInput,
  parseIntegerInput,
} from '@/utils/format';
import type { ActiveSet, ActiveSetPatch, LastPerformanceSet } from '@/types/workout';

interface SetRowProps {
  exerciseId: string;
  index: number;
  set: ActiveSet;
  previous: LastPerformanceSet | undefined;
  /** Meta de repeticiones de la rutina ('10-12'); se muestra como placeholder. */
  targetReps?: string;
  onUpdate: (exerciseId: string, index: number, patch: ActiveSetPatch) => void;
  /** Devuelve el nuevo valor de `completed` (false si faltan repeticiones). */
  onToggle: (exerciseId: string, index: number) => boolean;
  onRemove: (exerciseId: string, index: number) => void;
}

const inputClass =
  'min-h-14 w-20 rounded-xl border border-gray-300 bg-white px-2 text-center text-xl font-bold text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100';

function SetRowComponent({ exerciseId, index, set, previous, targetReps, onUpdate, onToggle, onRemove }: SetRowProps) {
  const [weightText, setWeightText] = useState(() => formatNumberInput(set.weightKg));
  const [repsText, setRepsText] = useState(() => (set.reps === null ? '' : String(set.reps)));
  const [missingReps, setMissingReps] = useState(false);

  // Si el valor cambia desde fuera, refleja el texto sin pisar lo que se está tecleando
  // ("40," sigue siendo 40 para el store). Patrón "ajustar estado durante el render".
  const [seenWeight, setSeenWeight] = useState(set.weightKg);
  if (seenWeight !== set.weightKg) {
    setSeenWeight(set.weightKg);
    if (parseDecimalInput(weightText) !== set.weightKg) setWeightText(formatNumberInput(set.weightKg));
  }
  const [seenReps, setSeenReps] = useState(set.reps);
  if (seenReps !== set.reps) {
    setSeenReps(set.reps);
    if (parseIntegerInput(repsText) !== set.reps) setRepsText(set.reps === null ? '' : String(set.reps));
  }

  const handleToggle = () => {
    const ok = onToggle(exerciseId, index);
    setMissingReps(!ok && !set.completed);
  };

  return (
    <View
      testID={`set-row-${exerciseId}-${index}`}
      className={`mb-2 rounded-xl p-2 ${set.completed ? 'bg-green-50 dark:bg-green-950' : ''}`}>
      <View className="flex-row items-center">
        <Pressable
          testID={`set-remove-${exerciseId}-${index}`}
          onPress={() => onRemove(exerciseId, index)}
          onLongPress={() => onRemove(exerciseId, index)}
          accessibilityRole="button"
          accessibilityLabel={`Eliminar serie ${index + 1}`}
          hitSlop={8}
          className="mr-1 h-10 w-8 items-center justify-center">
          <Text className="text-base text-gray-500 dark:text-gray-400">✕</Text>
        </Pressable>
        <Text className="w-6 text-center text-lg font-bold text-gray-900 dark:text-gray-100">{index + 1}</Text>
        <Text
          testID={`set-previous-${exerciseId}-${index}`}
          className="mx-2 w-20 text-center text-sm text-gray-600 dark:text-gray-400">
          {previous ? formatSetReference(previous.weightKg, previous.reps) : '—'}
        </Text>
        <TextInput
          testID={`set-weight-${exerciseId}-${index}`}
          accessibilityLabel={`Kilos de la serie ${index + 1}`}
          value={weightText}
          onChangeText={(text) => {
            setWeightText(text);
            onUpdate(exerciseId, index, { weightKg: parseDecimalInput(text) });
          }}
          keyboardType="decimal-pad"
          selectTextOnFocus
          placeholder="kg"
          placeholderTextColor="#9ca3af"
          className={`${inputClass} mr-2`}
        />
        <TextInput
          testID={`set-reps-${exerciseId}-${index}`}
          accessibilityLabel={`Repeticiones de la serie ${index + 1}`}
          value={repsText}
          onChangeText={(text) => {
            setRepsText(text);
            if (text.trim() !== '') setMissingReps(false);
            onUpdate(exerciseId, index, { reps: parseIntegerInput(text) });
          }}
          keyboardType="number-pad"
          selectTextOnFocus
          placeholder={targetReps ?? 'reps'}
          placeholderTextColor="#9ca3af"
          className={`${inputClass} mr-2`}
        />
        <Pressable
          testID={`set-complete-${exerciseId}-${index}`}
          onPress={handleToggle}
          accessibilityRole="button"
          accessibilityLabel={set.completed ? `Desmarcar serie ${index + 1}` : `Completar serie ${index + 1}`}
          accessibilityState={{ checked: set.completed }}
          className={`h-14 w-14 items-center justify-center rounded-xl ${
            set.completed ? 'bg-green-600' : 'bg-gray-300 dark:bg-gray-700'
          }`}>
          <Text className={`text-2xl font-bold ${set.completed ? 'text-white' : 'text-gray-700 dark:text-gray-200'}`}>
            ✓
          </Text>
        </Pressable>
      </View>
      {missingReps ? (
        <Text
          testID={`set-hint-${exerciseId}-${index}`}
          className="mt-1 text-center text-sm font-semibold text-amber-700 dark:text-amber-300">
          Indica las repeticiones para completar la serie
        </Text>
      ) : null}
    </View>
  );
}

export const SetRow = memo(SetRowComponent);
