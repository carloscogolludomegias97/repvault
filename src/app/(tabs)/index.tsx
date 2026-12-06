import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TextInput, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { FilterChip } from '@/components/FilterChip';
import { ExerciseListItem } from '@/components/exercises/ExerciseListItem';
import { MUSCLE_GROUPS, MUSCLE_GROUP_LABELS } from '@/constants/muscleGroups';
import type { Exercise } from '@/db/schema';
import { useExerciseStore } from '@/store/useExerciseStore';

export default function ExercisesScreen() {
  const router = useRouter();
  const exercises = useExerciseStore((s) => s.exercises);
  const filters = useExerciseStore((s) => s.filters);
  const isLoading = useExerciseStore((s) => s.isLoading);
  const error = useExerciseStore((s) => s.error);
  const loadExercises = useExerciseStore((s) => s.loadExercises);
  const setSearch = useExerciseStore((s) => s.setSearch);
  const setMuscleGroup = useExerciseStore((s) => s.setMuscleGroup);
  const toggleOnlyCoach = useExerciseStore((s) => s.toggleOnlyCoach);

  useFocusEffect(
    useCallback(() => {
      loadExercises();
    }, [loadExercises]),
  );

  const openExercise = useCallback(
    (exercise: Exercise) => router.push({ pathname: '/exercise/[id]', params: { id: exercise.id } }),
    [router],
  );

  const hasFilters = filters.search.trim() !== '' || filters.muscleGroup !== null || filters.onlyCoach;

  return (
    <View className="flex-1 bg-gray-100 dark:bg-black">
      <View className="px-4 pt-3">
        <TextInput
          testID="exercise-search-input"
          accessibilityLabel="Buscar ejercicio"
          value={filters.search}
          onChangeText={setSearch}
          placeholder="Buscar ejercicio..."
          placeholderTextColor="#9ca3af"
          autoCorrect={false}
          clearButtonMode="while-editing"
          className="min-h-14 rounded-xl border border-gray-300 bg-white px-4 text-base text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
        />
      </View>

      <View className="py-3">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-4">
          <FilterChip
            testID="muscle-chip-all"
            label="Todos"
            selected={filters.muscleGroup === null}
            onPress={() => setMuscleGroup(null)}
          />
          {MUSCLE_GROUPS.map((group) => (
            <FilterChip
              key={group}
              testID={`muscle-chip-${group}`}
              label={MUSCLE_GROUP_LABELS[group]}
              selected={filters.muscleGroup === group}
              onPress={() => setMuscleGroup(group)}
            />
          ))}
          <FilterChip
            testID="only-coach-toggle"
            label="Solo entrenadora"
            selected={filters.onlyCoach}
            onPress={toggleOnlyCoach}
          />
        </ScrollView>
      </View>

      {error ? (
        <View testID="exercise-error" className="mx-4 mb-3 rounded-xl bg-red-100 p-4 dark:bg-red-950">
          <Text className="text-base text-red-900 dark:text-red-100">{error}</Text>
        </View>
      ) : null}

      {isLoading && exercises.length === 0 ? (
        <View testID="exercise-loading" className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <FlatList
          testID="exercise-list"
          data={exercises}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ExerciseListItem exercise={item} onPress={openExercise} />}
          contentContainerStyle={{ paddingBottom: 112, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            error ? undefined : (
              <EmptyState
                testID="exercise-empty"
                title={hasFilters ? 'Sin resultados' : 'Aún no hay ejercicios'}
                message={
                  hasFilters
                    ? 'Prueba con otra búsqueda o quita los filtros.'
                    : 'Pulsa + para añadir tu primer ejercicio.'
                }
              />
            )
          }
        />
      )}

      <Fab
        testID="add-exercise-fab"
        accessibilityLabel="Añadir ejercicio"
        onPress={() => router.push('/exercise/new')}
      />
    </View>
  );
}
