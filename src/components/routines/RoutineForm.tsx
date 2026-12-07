import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import {
  RoutineExerciseEditor,
  type EditorRow,
} from '@/components/routines/RoutineExerciseEditor';
import { RoutineExercisePickerModal } from '@/components/routines/RoutineExercisePickerModal';
import type { Exercise } from '@/db/schema';
import {
  DEFAULT_ROUTINE_EXERCISE,
  RoutineValidationError,
  type RoutineDetail,
  type RoutineInput,
} from '@/types/routine';
import { parseIntegerInput } from '@/utils/format';
import { validateRoutineInput } from '@/utils/routine';
import { randomUUID } from '@/utils/uuid';

interface RoutineFormProps {
  initialValues?: RoutineDetail;
  submitLabel: string;
  /** Devuelve `true` si se guardó; el formulario queda bloqueado para evitar duplicados por doble toque. */
  onSubmit: (input: RoutineInput) => boolean;
  /** Error de validación devuelto por el store/repositorio (se resalta campo y fila). */
  validationError?: RoutineValidationError | null;
  /** Otro mensaje de error (p. ej. fallo de BD). */
  errorMessage?: string | null;
  /** Contenido extra bajo el botón principal. */
  children?: ReactNode;
}

const inputClass =
  'min-h-14 rounded-xl border bg-white px-4 text-base text-gray-900 dark:bg-gray-800 dark:text-gray-100';
const labelClass = 'mb-2 mt-5 text-sm font-bold uppercase text-gray-700 dark:text-gray-300';

function toRows(initial?: RoutineDetail): EditorRow[] {
  return (initial?.exercises ?? []).map((e) => ({
    key: randomUUID(),
    exerciseId: e.exercise.id,
    name: e.exercise.name,
    targetSets: String(e.targetSets),
    targetReps: e.targetReps,
    restSeconds: String(e.restSeconds),
    notes: e.notes ?? '',
  }));
}

/** Convierte las filas de texto a la entrada del repositorio (campos numéricos inválidos -> NaN). */
export function rowsToInput(
  name: string,
  description: string,
  isFromCoach: boolean,
  rows: readonly EditorRow[],
): RoutineInput {
  return {
    name,
    description: description.trim() || null,
    isFromCoach,
    exercises: rows.map((r) => ({
      exerciseId: r.exerciseId,
      targetSets: parseIntegerInput(r.targetSets) ?? Number.NaN,
      targetReps: r.targetReps,
      restSeconds: parseIntegerInput(r.restSeconds) ?? Number.NaN,
      notes: r.notes.trim() || null,
    })),
  };
}

export function RoutineForm({
  initialValues,
  submitLabel,
  onSubmit,
  validationError,
  errorMessage,
  children,
}: RoutineFormProps) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [description, setDescription] = useState(initialValues?.description ?? '');
  const [isFromCoach, setIsFromCoach] = useState(initialValues?.isFromCoach ?? false);
  const [rows, setRows] = useState<EditorRow[]>(() => toRows(initialValues));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [localError, setLocalError] = useState<RoutineValidationError | null>(null);
  const savedRef = useRef(false);

  const error = localError ?? validationError ?? null;
  const addedIds = useMemo(() => new Set(rows.map((r) => r.exerciseId)), [rows]);

  const updateRow = (index: number, patch: Partial<EditorRow>) => {
    setLocalError(null);
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };
  const moveRow = (index: number, direction: -1 | 1) => {
    setLocalError(null);
    setRows((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };
  const removeRow = (index: number) => {
    setLocalError(null);
    setRows((prev) => prev.filter((_, i) => i !== index));
  };
  const addExercise = (exercise: Exercise) => {
    setLocalError(null);
    setRows((prev) =>
      prev.some((r) => r.exerciseId === exercise.id)
        ? prev
        : [
            ...prev,
            {
              key: randomUUID(),
              exerciseId: exercise.id,
              name: exercise.name,
              targetSets: String(DEFAULT_ROUTINE_EXERCISE.targetSets),
              targetReps: DEFAULT_ROUTINE_EXERCISE.targetReps,
              restSeconds: String(DEFAULT_ROUTINE_EXERCISE.restSeconds),
              notes: '',
            },
          ],
    );
  };

  const handleSubmit = () => {
    if (savedRef.current) return;
    const input = rowsToInput(name, description, isFromCoach, rows);
    try {
      validateRoutineInput(input);
    } catch (e) {
      if (e instanceof RoutineValidationError) {
        setLocalError(e);
        return;
      }
      throw e;
    }
    setLocalError(null);
    savedRef.current = onSubmit(input);
  };

  const fieldIs = (field: RoutineValidationError['field']) =>
    error?.field === field && error.exerciseIndex === null;
  const rowError = (index: number) => (error && error.exerciseIndex === index ? error : null);

  return (
    <ScrollView
      className="flex-1 bg-gray-100 dark:bg-black"
      contentContainerClassName="p-4 pb-12"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive">
      <Text className={labelClass}>Nombre *</Text>
      <TextInput
        testID="routine-name-input"
        accessibilityLabel="Nombre de la rutina"
        value={name}
        onChangeText={(t) => {
          setLocalError(null);
          setName(t);
        }}
        placeholder="Ej. Tren superior"
        placeholderTextColor="#9ca3af"
        className={`${inputClass} ${fieldIs('name') ? 'border-red-600 dark:border-red-400' : 'border-gray-300 dark:border-gray-600'}`}
      />

      <Text className={labelClass}>Descripción</Text>
      <TextInput
        testID="routine-description-input"
        accessibilityLabel="Descripción de la rutina"
        value={description}
        onChangeText={setDescription}
        placeholder="Opcional"
        placeholderTextColor="#9ca3af"
        multiline
        textAlignVertical="top"
        className={`${inputClass} min-h-24 border-gray-300 py-3 dark:border-gray-600`}
      />

      <View className="mt-5 min-h-14 flex-row items-center justify-between rounded-xl bg-white px-4 dark:bg-gray-900">
        <Text className="text-base font-semibold text-gray-900 dark:text-gray-100">Rutina de mi entrenadora</Text>
        <Switch
          testID="routine-coach-switch"
          accessibilityLabel="Rutina de mi entrenadora"
          value={isFromCoach}
          onValueChange={setIsFromCoach}
        />
      </View>

      <Text className={labelClass}>Ejercicios *</Text>
      {rows.length === 0 ? (
        <Text
          testID="routine-form-no-exercises"
          className={`mb-3 text-base ${fieldIs('exercises') ? 'font-semibold text-red-600 dark:text-red-400' : 'text-gray-600 dark:text-gray-400'}`}>
          Aún no has añadido ejercicios.
        </Text>
      ) : null}
      {rows.map((row, index) => {
        const rowErr = rowError(index);
        return (
          <RoutineExerciseEditor
            key={row.key}
            row={row}
            index={index}
            total={rows.length}
            errorField={rowErr?.field ?? null}
            errorMessage={rowErr?.message ?? null}
            onChange={updateRow}
            onMove={moveRow}
            onRemove={removeRow}
          />
        );
      })}
      <Pressable
        testID="routine-add-exercise-button"
        accessibilityRole="button"
        accessibilityLabel="Añadir ejercicio"
        onPress={() => setPickerOpen(true)}
        className="min-h-14 items-center justify-center rounded-xl border border-indigo-600 active:opacity-70">
        <Text className="text-lg font-bold text-indigo-700 dark:text-indigo-300">+ Añadir ejercicio</Text>
      </Pressable>

      {error && error.exerciseIndex === null ? (
        <Text
          testID="routine-form-error"
          accessibilityRole="alert"
          className="mt-4 overflow-hidden rounded-xl bg-red-100 p-4 text-base text-red-900 dark:bg-red-950 dark:text-red-100">
          {error.message}
        </Text>
      ) : null}
      {error && error.exerciseIndex !== null ? (
        <Text
          testID="routine-form-error"
          accessibilityRole="alert"
          className="mt-4 overflow-hidden rounded-xl bg-red-100 p-4 text-base text-red-900 dark:bg-red-950 dark:text-red-100">
          {`Ejercicio ${error.exerciseIndex + 1}: ${error.message}`}
        </Text>
      ) : null}
      {!error && errorMessage ? (
        <Text
          testID="routine-form-error"
          accessibilityRole="alert"
          className="mt-4 overflow-hidden rounded-xl bg-red-100 p-4 text-base text-red-900 dark:bg-red-950 dark:text-red-100">
          {errorMessage}
        </Text>
      ) : null}

      <Pressable
        testID="routine-submit-button"
        accessibilityRole="button"
        accessibilityLabel={submitLabel}
        onPress={handleSubmit}
        className="mt-8 min-h-14 items-center justify-center rounded-xl bg-indigo-600 active:bg-indigo-700">
        <Text className="text-lg font-bold text-white">{submitLabel}</Text>
      </Pressable>
      {children}

      <RoutineExercisePickerModal
        visible={pickerOpen}
        addedIds={addedIds}
        onSelect={addExercise}
        onClose={() => setPickerOpen(false)}
      />
    </ScrollView>
  );
}
