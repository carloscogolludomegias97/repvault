import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { AboutSection } from '@/components/profile/AboutSection';
import { AppearanceSection } from '@/components/profile/AppearanceSection';
import { BackupCard } from '@/components/profile/BackupCard';
import { HealthCard } from '@/components/profile/HealthCard';
import { PendingSyncBanner } from '@/components/profile/PendingSyncBanner';
import { ProfileStats } from '@/components/profile/ProfileStats';
import { getGlobalStats } from '@/db/repositories/workoutRepository';
import { useHealthStore } from '@/store/useHealthStore';
import type { GlobalStats } from '@/types/health';

const EMPTY_STATS: GlobalStats = { totalWorkouts: 0, totalVolumeKg: 0, totalExercises: 0 };

export default function PerfilScreen() {
  const [stats, setStats] = useState<GlobalStats>(EMPTY_STATS);
  const latestWeightKg = useHealthStore((s) => s.latestWeightKg);
  const checkStatus = useHealthStore((s) => s.checkStatus);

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
      void checkStatus();
    }, [loadStats, checkStatus]),
  );

  return (
    <ScrollView testID="profile-screen" className="flex-1 bg-gray-100 dark:bg-black" contentContainerClassName="p-4 pb-12">
      <Text className="text-2xl font-bold text-gray-900 dark:text-gray-100">Perfil</Text>
      <HealthCard />
      <PendingSyncBanner />
      <ProfileStats stats={stats} latestWeightKg={latestWeightKg} />
      <AppearanceSection />
      <BackupCard onImported={loadStats} />
      <AboutSection />
    </ScrollView>
  );
}
