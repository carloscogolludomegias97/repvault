import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useHealthStore } from '@/store/useHealthStore';

export function PendingSyncBanner() {
  const status = useHealthStore((s) => s.permissionStatus);
  const unsyncedCount = useHealthStore((s) => s.unsyncedCount);
  const isSyncing = useHealthStore((s) => s.isSyncing);
  const error = useHealthStore((s) => s.error);
  const syncAllPending = useHealthStore((s) => s.syncAllPending);
  const [result, setResult] = useState<string | null>(null);

  if (status !== 'granted' || (unsyncedCount <= 0 && !result)) return null;

  const onPress = async () => {
    setResult(null);
    const { synced, failed } = await syncAllPending();
    setResult(
      failed > 0
        ? `${synced} sincronizada(s), ${failed} con error`
        : synced > 0
          ? `${synced} sesión(es) sincronizada(s)`
          : null,
    );
  };

  return (
    <View testID="health-pending-banner" className="mt-4 rounded-2xl bg-amber-100 p-4 dark:bg-amber-900">
      {unsyncedCount > 0 ? (
        <Text className="text-base font-bold text-amber-900 dark:text-amber-100">
          {unsyncedCount} {unsyncedCount === 1 ? 'sesión pendiente' : 'sesiones pendientes'} de sincronizar
        </Text>
      ) : null}
      {result ? (
        <Text testID="health-sync-result" className="mt-1 text-sm text-amber-900 dark:text-amber-100">
          {result}
        </Text>
      ) : null}
      {error ? (
        <Text testID="health-sync-error" className="mt-1 text-sm text-red-700 dark:text-red-300">
          {error}
        </Text>
      ) : null}
      {unsyncedCount > 0 ? (
        <Pressable
          testID="health-sync-all-button"
          accessibilityRole="button"
          accessibilityLabel="Sincronizar ahora"
          disabled={isSyncing}
          onPress={() => void onPress()}
          className="mt-3 min-h-14 flex-row items-center justify-center rounded-xl bg-blue-600 active:opacity-70 disabled:opacity-50">
          {isSyncing ? <ActivityIndicator color="#fff" /> : null}
          <Text className="ml-2 text-lg font-bold text-white">Sincronizar ahora</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
