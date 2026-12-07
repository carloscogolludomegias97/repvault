import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FilterChip } from '@/components/FilterChip';
import { MUSCLE_GROUPS, MUSCLE_GROUP_LABELS, getMuscleGroupLabel } from '@/constants/muscleGroups';
import { getAllExercises } from '@/db/repositories/exerciseRepository';
import type { Exercise, MuscleGroup } from '@/db/schema';

interface RoutineExercisePickerModalProps {
  visible: boolean;
  /** Ids ya presentes en la rutina (se muestran deshabilitados). */
  addedIds: ReadonlySet<string>;
  onSelect: (exercise: Exercise) => void;
  onClose: () => void;
}

export function RoutineExercisePickerModal({ visible, addedIds, onSelect, onClose }: RoutineExercisePickerModalProps) {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  const exercises = useMemo(
    () => (visible ? getAllExercises({ search, muscleGroup: group ?? undefined }) : []),
    [visible, search, group],
  );

  const close = () => {
    setSearch('');
    setGroup(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View testID="routine-exercise-picker" className="flex-1 bg-gray-100 dark:bg-black">
        <View className="flex-row items-center px-4 pb-2 pt-4">
          <TextInput
            testID="routine-picker-search"
            accessibilityLabel="Buscar ejercicio"
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar ejercicio..."
            placeholderTextColor="#9ca3af"
            autoCorrect={false}
            className="mr-3 min-h-14 flex-1 rounded-xl border border-gray-300 bg-white px-4 text-base text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
          <Pressable
            testID="routine-picker-close"
            accessibilityRole="button"
            accessibilityLabel="Cerrar selector"
            onPress={close}
            className="min-h-14 justify-center px-2 active:opacity-70">
            <Text className="text-lg font-bold text-indigo-700 dark:text-indigo-300">Cerrar</Text>
          </Pressable>
        </View>
        <View className="pb-2">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-4">
            <FilterChip testID="routine-picker-chip-all" label="Todos" selected={group === null} onPress={() => setGroup(null)} />
            {MUSCLE_GROUPS.map((g) => (
              <FilterChip
                key={g}
                testID={`routine-picker-chip-${g}`}
                label={MUSCLE_GROUP_LABELS[g]}
                selected={group === g}
                onPress={() => setGroup(g)}
              />
            ))}
          </ScrollView>
        </View>
        <FlatList
          testID="routine-picker-list"
          data={exercises}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 32, flexGrow: 1 }}
          ListEmptyComponent={<EmptyState testID="routine-picker-empty" title="Sin resultados" />}
          renderItem={({ item }) => {
            const added = addedIds.has(item.id);
            return (
              <Pressable
                testID={`routine-picker-item-${item.id}`}
                disabled={added}
                onPress={() => {
                  onSelect(item);
                  close();
                }}
                accessibilityRole="button"
                accessibilityLabel={`${item.name}${added ? ', ya añadido' : ''}`}
                accessibilityState={{ disabled: added }}
                className={`mx-4 mb-3 min-h-16 flex-row items-center justify-between rounded-2xl bg-white p-4 active:opacity-70 dark:bg-gray-900 ${
                  added ? 'opacity-40' : ''
                }`}>
                <View className="mr-2 flex-1">
                  <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">{item.name}</Text>
                  <Text className="text-sm text-gray-600 dark:text-gray-400">{getMuscleGroupLabel(item.muscleGroup)}</Text>
                </View>
                {added ? <Text className="text-sm font-bold text-green-700 dark:text-green-400">Añadido</Text> : null}
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}
