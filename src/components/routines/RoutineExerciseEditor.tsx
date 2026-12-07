import { Pressable, Text, TextInput, View } from 'react-native';

import { FilterChip } from '@/components/FilterChip';
import type { RoutineValidationField } from '@/types/routine';

/** Fila editable del constructor: los campos numéricos se guardan como texto mientras se teclea. */
export interface EditorRow {
  /** Clave de React (no es el exerciseId: se puede reordenar sin remontar inputs). */
  key: string;
  exerciseId: string;
  name: string;
  targetSets: string;
  targetReps: string;
  restSeconds: string;
  notes: string;
}

export const REST_QUICK_OPTIONS = [60, 90, 120] as const;

interface RoutineExerciseEditorProps {
  row: EditorRow;
  index: number;
  total: number;
  /** Campo con error en esta fila (si lo hay). */
  errorField: RoutineValidationField | null;
  errorMessage: string | null;
  onChange: (index: number, patch: Partial<EditorRow>) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
}

const inputBase =
  'min-h-14 rounded-xl border bg-white px-3 text-center text-lg font-bold text-gray-900 dark:bg-gray-800 dark:text-gray-100';
const normalBorder = 'border-gray-300 dark:border-gray-600';
const errorBorder = 'border-red-600 dark:border-red-400';
const labelClass = 'mb-1 text-xs font-bold uppercase text-gray-600 dark:text-gray-400';

export function RoutineExerciseEditor({
  row,
  index,
  total,
  errorField,
  errorMessage,
  onChange,
  onMove,
  onRemove,
}: RoutineExerciseEditorProps) {
  const border = (field: RoutineValidationField) => (errorField === field ? errorBorder : normalBorder);
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const moveClass = 'min-h-12 min-w-12 items-center justify-center rounded-xl bg-gray-200 active:opacity-70 dark:bg-gray-700';

  return (
    <View
      testID={`routine-form-exercise-${index}`}
      className={`mb-4 rounded-2xl bg-white p-4 dark:bg-gray-900 ${errorField ? 'border-2 border-red-600 dark:border-red-400' : ''}`}>
      <View className="flex-row items-center">
        <Text className="mr-2 flex-1 text-lg font-bold text-gray-900 dark:text-gray-100">
          {index + 1}. {row.name}
        </Text>
        <Pressable
          testID={`move-up-${index}`}
          disabled={isFirst}
          accessibilityRole="button"
          accessibilityLabel={`Subir ${row.name}`}
          accessibilityState={{ disabled: isFirst }}
          onPress={() => onMove(index, -1)}
          className={`${moveClass} mr-2 ${isFirst ? 'opacity-30' : ''}`}>
          <Text className="text-xl text-gray-900 dark:text-gray-100">↑</Text>
        </Pressable>
        <Pressable
          testID={`move-down-${index}`}
          disabled={isLast}
          accessibilityRole="button"
          accessibilityLabel={`Bajar ${row.name}`}
          accessibilityState={{ disabled: isLast }}
          onPress={() => onMove(index, 1)}
          className={`${moveClass} ${isLast ? 'opacity-30' : ''}`}>
          <Text className="text-xl text-gray-900 dark:text-gray-100">↓</Text>
        </Pressable>
      </View>

      <View className="mt-3 flex-row">
        <View className="mr-3 w-20">
          <Text className={labelClass}>Series</Text>
          <TextInput
            testID={`target-sets-${index}`}
            accessibilityLabel={`Series de ${row.name}`}
            value={row.targetSets}
            onChangeText={(t) => onChange(index, { targetSets: t })}
            keyboardType="number-pad"
            selectTextOnFocus
            className={`${inputBase} ${border('targetSets')}`}
          />
        </View>
        <View className="mr-3 w-28">
          <Text className={labelClass}>Reps</Text>
          <TextInput
            testID={`target-reps-${index}`}
            accessibilityLabel={`Repeticiones de ${row.name}`}
            value={row.targetReps}
            onChangeText={(t) => onChange(index, { targetReps: t })}
            keyboardType="numbers-and-punctuation"
            placeholder="8-10"
            placeholderTextColor="#9ca3af"
            selectTextOnFocus
            className={`${inputBase} ${border('targetReps')}`}
          />
        </View>
        <View className="w-24">
          <Text className={labelClass}>Descanso (s)</Text>
          <TextInput
            testID={`rest-seconds-${index}`}
            accessibilityLabel={`Descanso en segundos de ${row.name}`}
            value={row.restSeconds}
            onChangeText={(t) => onChange(index, { restSeconds: t })}
            keyboardType="number-pad"
            selectTextOnFocus
            className={`${inputBase} ${border('restSeconds')}`}
          />
        </View>
      </View>

      <View className="mt-3 flex-row flex-wrap">
        {REST_QUICK_OPTIONS.map((s) => (
          <FilterChip
            key={s}
            testID={`rest-chip-${index}-${s}`}
            label={`${s}s`}
            selected={row.restSeconds.trim() === String(s)}
            onPress={() => onChange(index, { restSeconds: String(s) })}
          />
        ))}
      </View>

      <TextInput
        testID={`exercise-notes-${index}`}
        accessibilityLabel={`Notas de ${row.name} en esta rutina`}
        value={row.notes}
        onChangeText={(t) => onChange(index, { notes: t })}
        placeholder="Notas para esta rutina (opcional)"
        placeholderTextColor="#9ca3af"
        multiline
        textAlignVertical="top"
        className="mt-3 min-h-14 rounded-xl border border-gray-300 bg-white p-3 text-base text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
      />

      {errorMessage ? (
        <Text
          testID={`routine-form-exercise-error-${index}`}
          accessibilityRole="alert"
          className="mt-2 text-sm font-semibold text-red-600 dark:text-red-400">
          {errorMessage}
        </Text>
      ) : null}

      <Pressable
        testID={`remove-exercise-${index}`}
        accessibilityRole="button"
        accessibilityLabel={`Quitar ${row.name} de la rutina`}
        onPress={() => onRemove(index)}
        className="mt-3 min-h-12 items-center justify-center rounded-xl active:opacity-70">
        <Text className="text-base font-semibold text-red-600 dark:text-red-400">Quitar de la rutina</Text>
      </Pressable>
    </View>
  );
}
