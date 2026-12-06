import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TextInput, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Fab } from '@/components/Fab';
import { FilterChip } from '@/components/FilterChip';
import { RoutineCard } from '@/components/routines/RoutineCard';
import { useStartRoutine } from '@/components/routines/useStartRoutine';
import { getOriginFilter, useRoutineStore } from '@/store/useRoutineStore';
import type { RoutineSummary } from '@/types/routine';

export default function RoutinesScreen() {
  const router = useRouter();
  const routines = useRoutineStore((s) => s.routines);
  const filters = useRoutineStore((s) => s.filters);
  const isLoading = useRoutineStore((s) => s.isLoading);
  const error = useRoutineStore((s) => s.error);
  const loadRoutines = useRoutineStore((s) => s.loadRoutines);
  const setSearch = useRoutineStore((s) => s.setSearch);
  const setOriginFilter = useRoutineStore((s) => s.setOriginFilter);
  const startRoutine = useStartRoutine();

  useFocusEffect(
    useCallback(() => {
      loadRoutines();
    }, [loadRoutines]),
  );

  const open = useCallback(
    (r: RoutineSummary) => router.push({ pathname: '/routine/[id]', params: { id: r.id } }),
    [router],
  );
  const train = useCallback((r: RoutineSummary) => startRoutine(r.id), [startRoutine]);

  const origin = getOriginFilter(filters);
  const hasFilters = filters.search.trim() !== '' || origin !== 'all';

  return (
    <View className="flex-1 bg-gray-100 dark:bg-black">
      <View className="px-4 pt-3">
        <TextInput
          testID="routine-search-input"
          accessibilityLabel="Buscar rutina"
          value={filters.search}
          onChangeText={setSearch}
          placeholder="Buscar rutina..."
          placeholderTextColor="#9ca3af"
          autoCorrect={false}
          clearButtonMode="while-editing"
          className="min-h-14 rounded-xl border border-gray-300 bg-white px-4 text-base text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
        />
      </View>
      <View className="py-3">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="px-4">
          <FilterChip testID="routine-filter-all" label="Todas" selected={origin === 'all'} onPress={() => setOriginFilter('all')} />
          <FilterChip
            testID="routine-filter-coach"
            label="Entrenadora"
            selected={origin === 'coach'}
            onPress={() => setOriginFilter('coach')}
          />
          <FilterChip testID="routine-filter-mine" label="Mías" selected={origin === 'mine'} onPress={() => setOriginFilter('mine')} />
        </ScrollView>
      </View>

      {error ? (
        <View testID="routine-error" className="mx-4 mb-3 rounded-xl bg-red-100 p-4 dark:bg-red-950">
          <Text accessibilityRole="alert" className="text-base text-red-900 dark:text-red-100">
            {error}
          </Text>
        </View>
      ) : null}

      {isLoading && routines.length === 0 ? (
        <ActivityIndicator className="mt-8" />
      ) : (
        <FlatList
          testID="routine-list"
          data={routines}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <RoutineCard routine={item} onPress={open} onTrain={train} />}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 112, flexGrow: 1 }}
          ListEmptyComponent={
            <EmptyState
              testID="routine-empty"
              title={hasFilters ? 'Sin resultados' : 'Aún no hay rutinas'}
              message={
                hasFilters ? 'Prueba con otra búsqueda o filtro.' : 'Crea tu primera rutina con el botón +.'
              }
            />
          }
        />
      )}

      <Fab testID="add-routine-fab" accessibilityLabel="Nueva rutina" onPress={() => router.push('/routine/new')} />
    </View>
  );
}
