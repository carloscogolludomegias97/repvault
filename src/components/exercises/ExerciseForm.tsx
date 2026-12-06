import { useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { FilterChip } from '@/components/FilterChip';
import { MUSCLE_GROUPS, MUSCLE_GROUP_LABELS } from '@/constants/muscleGroups';
import type { CreateExerciseInput } from '@/db/repositories/exerciseRepository';
import type { Exercise, MuscleGroup } from '@/db/schema';

interface ExerciseFormProps {
  initialValues?: Exercise;
  submitLabel: string;
  /** Devuelve `true` si se guardó; el formulario queda bloqueado para evitar duplicados por doble toque. */
  onSubmit: (values: CreateExerciseInput) => boolean;
  isSubmitting?: boolean;
  /** Contenido extra bajo el botón principal (p. ej. "Eliminar"). */
  children?: ReactNode;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0;
  } catch {
    return false;
  }
}

const inputClass =
  'min-h-14 rounded-xl border border-gray-300 bg-white px-4 text-base text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100';
const labelClass = 'mb-2 mt-5 text-sm font-bold uppercase text-gray-700 dark:text-gray-300';

export function ExerciseForm({ initialValues, submitLabel, onSubmit, isSubmitting, children }: ExerciseFormProps) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>(initialValues?.muscleGroup ?? 'chest');
  const [equipment, setEquipment] = useState(initialValues?.equipment ?? '');
  const [coachNotes, setCoachNotes] = useState(initialValues?.coachNotes ?? '');
  const [videoUrl, setVideoUrl] = useState(initialValues?.videoUrl ?? '');
  const [isFromCoach, setIsFromCoach] = useState(initialValues?.isFromCoach ?? true);
  const [submitted, setSubmitted] = useState(false);
  const savedRef = useRef(false);

  const nameError = name.trim() ? null : 'El nombre es obligatorio';
  const urlError = videoUrl.trim() && !isValidHttpUrl(videoUrl) ? 'Introduce una URL válida (http o https)' : null;
  const canOpenVideo = videoUrl.trim() !== '' && urlError === null;

  const handleSubmit = () => {
    setSubmitted(true);
    if (nameError || urlError || savedRef.current) return;
    savedRef.current = onSubmit({
      name: name.trim(),
      muscleGroup,
      equipment: equipment.trim() || null,
      coachNotes: coachNotes.trim() || null,
      videoUrl: videoUrl.trim() || null,
      isFromCoach,
    });
  };

  return (
    <ScrollView
      className="flex-1 bg-gray-100 dark:bg-black"
      contentContainerClassName="p-4 pb-12"
      keyboardShouldPersistTaps="handled"
      // iOS: evita que el teclado tape los campos inferiores (notas, URL del vídeo).
      // Android usa softwareKeyboardLayoutMode "resize" (valor por defecto de Expo).
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive">
      <Text className={labelClass}>Nombre *</Text>
      <TextInput
        testID="exercise-name-input"
        accessibilityLabel="Nombre del ejercicio"
        value={name}
        onChangeText={setName}
        placeholder="Ej. Press de banca"
        placeholderTextColor="#9ca3af"
        className={inputClass}
      />
      {submitted && nameError ? (
        <Text testID="exercise-name-error" className="mt-1 text-sm text-red-600 dark:text-red-400">
          {nameError}
        </Text>
      ) : null}

      <Text className={labelClass}>Grupo muscular</Text>
      <View className="flex-row flex-wrap">
        {MUSCLE_GROUPS.map((group) => (
          <View key={group} className="mb-2">
            <FilterChip
              testID={`form-muscle-chip-${group}`}
              label={MUSCLE_GROUP_LABELS[group]}
              selected={muscleGroup === group}
              onPress={() => setMuscleGroup(group)}
            />
          </View>
        ))}
      </View>

      <Text className={labelClass}>Equipamiento</Text>
      <TextInput
        testID="exercise-equipment-input"
        accessibilityLabel="Equipamiento"
        value={equipment}
        onChangeText={setEquipment}
        placeholder="Ej. Barra, mancuernas, máquina"
        placeholderTextColor="#9ca3af"
        className={inputClass}
      />

      <Text className={labelClass}>Notas de la entrenadora</Text>
      <TextInput
        testID="exercise-notes-input"
        accessibilityLabel="Notas técnicas de la entrenadora"
        value={coachNotes}
        onChangeText={setCoachNotes}
        placeholder="Técnica, respiración, errores comunes..."
        placeholderTextColor="#a16207"
        multiline
        textAlignVertical="top"
        className="min-h-32 rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-base text-gray-900 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-50"
      />

      <Text className={labelClass}>Vídeo (URL)</Text>
      <TextInput
        testID="exercise-video-input"
        accessibilityLabel="URL del vídeo"
        value={videoUrl}
        onChangeText={setVideoUrl}
        placeholder="https://..."
        placeholderTextColor="#9ca3af"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        className={inputClass}
      />
      {urlError ? (
        <Text testID="exercise-video-error" className="mt-1 text-sm text-red-600 dark:text-red-400">
          {urlError}
        </Text>
      ) : null}
      {canOpenVideo ? (
        <Pressable
          testID="open-video-button"
          accessibilityRole="button"
          accessibilityLabel="Abrir vídeo"
          onPress={() => void Linking.openURL(videoUrl.trim())}
          className="mt-2 min-h-12 items-center justify-center rounded-xl border border-indigo-600 active:opacity-70">
          <Text className="text-base font-semibold text-indigo-700 dark:text-indigo-300">Abrir vídeo</Text>
        </Pressable>
      ) : null}

      <View className="mt-5 min-h-14 flex-row items-center justify-between rounded-xl bg-white px-4 dark:bg-gray-900">
        <Text className="text-base font-semibold text-gray-900 dark:text-gray-100">De mi entrenadora</Text>
        <Switch
          testID="exercise-coach-switch"
          accessibilityLabel="De mi entrenadora"
          value={isFromCoach}
          onValueChange={setIsFromCoach}
        />
      </View>

      <Pressable
        testID="exercise-submit-button"
        accessibilityRole="button"
        accessibilityLabel={submitLabel}
        disabled={isSubmitting}
        onPress={handleSubmit}
        className="mt-8 min-h-14 items-center justify-center rounded-xl bg-indigo-600 active:bg-indigo-700 disabled:opacity-50">
        <Text className="text-lg font-bold text-white">{submitLabel}</Text>
      </Pressable>
      {children}
    </ScrollView>
  );
}
