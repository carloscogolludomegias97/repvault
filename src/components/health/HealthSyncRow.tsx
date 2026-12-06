import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useHealthStore } from '@/store/useHealthStore';

interface HealthSyncRowProps {
  sessionId: string;
  synced: boolean;
  /** Se llama tras un intento de sincronización para que la pantalla relea la sesión. */
  onSynced?: () => void;
}

/** Indicador discreto de sincronización con Salud en el detalle de una sesión. */
export function HealthSyncRow({ sessionId, synced, onSynced }: HealthSyncRowProps) {
  const router = useRouter();
  const platform = useHealthStore((s) => s.platform);
  const permissionStatus = useHealthStore((s) => s.permissionStatus);
  const syncSession = useHealthStore((s) => s.syncSession);
  const [busy, setBusy] = useState(false);

  if (platform === 'unsupported') return null;

  const connected = permissionStatus === 'granted';

  const onPress = async () => {
    if (!connected) {
      router.push('/profile');
      return;
    }
    setBusy(true);
    try {
      await syncSession(sessionId);
    } finally {
      setBusy(false);
      onSynced?.();
    }
  };

  return (
    <View testID="health-sync-status" className="mt-4 flex-row items-center justify-between rounded-xl bg-white p-3 dark:bg-gray-900">
      {synced ? (
        <Text className="text-base text-green-700 dark:text-green-400">✓ Sincronizado con Salud</Text>
      ) : (
        <>
          <Text className="flex-1 text-base text-gray-700 dark:text-gray-300">Pendiente de sincronizar</Text>
          <Pressable
            testID="health-sync-button"
            accessibilityRole="button"
            accessibilityLabel={connected ? 'Sincronizar' : 'Conectar con Salud'}
            disabled={busy}
            onPress={onPress}
            className="min-h-11 flex-row items-center justify-center rounded-lg bg-blue-600 px-4 active:opacity-70 disabled:opacity-50">
            {busy ? <ActivityIndicator color="#fff" /> : null}
            <Text className="text-base font-bold text-white">{connected ? 'Sincronizar' : 'Conectar con Salud'}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
