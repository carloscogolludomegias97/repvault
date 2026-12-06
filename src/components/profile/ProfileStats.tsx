import { Text, View } from 'react-native';

import type { GlobalStats } from '@/types/health';
import { formatNumberInput, formatVolumeKg } from '@/utils/format';

interface StatTileProps {
  testID: string;
  label: string;
  value: string;
}

function StatTile({ testID, label, value }: StatTileProps) {
  return (
    <View className="mb-3 w-1/2 pr-2">
      <View className="rounded-xl bg-gray-100 p-3 dark:bg-black">
        <Text className="text-xs font-bold uppercase text-gray-600 dark:text-gray-400">{label}</Text>
        <Text testID={testID} className="text-xl font-bold text-gray-900 dark:text-gray-100">
          {value}
        </Text>
      </View>
    </View>
  );
}

interface ProfileStatsProps {
  stats: GlobalStats;
  latestWeightKg: number | null;
}

export function ProfileStats({ stats, latestWeightKg }: ProfileStatsProps) {
  return (
    <View testID="profile-stats" className="mt-4 rounded-2xl bg-white p-4 dark:bg-gray-900">
      <Text className="mb-3 text-lg font-bold text-gray-900 dark:text-gray-100">Tus estadísticas</Text>
      <View className="flex-row flex-wrap">
        <StatTile testID="stat-total-workouts" label="Entrenamientos" value={String(stats.totalWorkouts)} />
        <StatTile testID="stat-total-volume" label="Volumen total" value={formatVolumeKg(stats.totalVolumeKg)} />
        <StatTile testID="stat-total-exercises" label="Ejercicios" value={String(stats.totalExercises)} />
        {latestWeightKg !== null ? (
          <StatTile testID="stat-body-weight" label="Peso corporal" value={`${formatNumberInput(latestWeightKg)} kg`} />
        ) : null}
      </View>
    </View>
  );
}
