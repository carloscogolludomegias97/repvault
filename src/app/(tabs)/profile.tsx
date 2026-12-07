import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { AboutSection } from '@/components/profile/AboutSection';
import { AppearanceSection } from '@/components/profile/AppearanceSection';
import { BackupCard } from '@/components/profile/BackupCard';
import { ProfileStats } from '@/components/profile/ProfileStats';
import { getGlobalStats } from '@/db/repositories/workoutRepository';
import type { GlobalStats } from '@/types/workout';

const EMPTY_STATS: GlobalStats = { totalWorkouts: 0, totalVolumeKg: 0, totalExercises: 0 };

export default function PerfilScreen() {
  const [stats, setStats] = useState<GlobalStats>(EMPTY_STATS);

  const loadStats = useCallback(() => {
    try {
      setStats(getGlobalStats());
    } catch (e) {
      console.warn('No se pudieron cargar las estadísticas:', e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStats();
    }, [loadStats]),
  );

  return (
    <ScrollView testID="profile-screen" className="flex-1 bg-gray-100 dark:bg-black" contentContainerClassName="p-4 pb-12">
      <Text className="text-2xl font-bold text-gray-900 dark:text-gray-100">Perfil</Text>
      <ProfileStats stats={stats} />
      <AppearanceSection />
      <BackupCard onImported={loadStats} />
      <AboutSection />
    </ScrollView>
  );
}
