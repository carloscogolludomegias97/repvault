import { Pressable, Switch, Text, View } from 'react-native';

import { useHealthStore } from '@/store/useHealthStore';
import type { HealthPermissionStatus, HealthPlatform } from '@/types/health';
import { formatDateTime } from '@/utils/format';

const TITLES: Record<HealthPlatform, string> = {
  apple_health: 'Apple Salud',
  health_connect: 'Google Health Connect',
  unsupported: 'Salud no disponible',
};

const STATUS_LABELS: Record<HealthPermissionStatus, string> = {
  granted: 'Conectado',
  not_determined: 'Sin conectar',
  denied: 'Permiso denegado',
  unavailable: 'No disponible',
};

export function HealthCard() {
  const platform = useHealthStore((s) => s.platform);
  const status = useHealthStore((s) => s.permissionStatus);
  const autoSyncEnabled = useHealthStore((s) => s.autoSyncEnabled);
  const lastSyncAt = useHealthStore((s) => s.lastSyncAt);
  const connectHealth = useHealthStore((s) => s.connectHealth);
  const toggleAutoSync = useHealthStore((s) => s.toggleAutoSync);
  const openHealthSettings = useHealthStore((s) => s.openHealthSettings);

  const granted = status === 'granted';
  const unsupported = platform === 'unsupported';
  // iOS solo muestra el diálogo la primera vez: tras `denied`, "Conectar" no hace nada y solo
  // sirve abrir los ajustes. En Android se mantiene "Conectar" (el diálogo puede volver a salir).
  const canConnect =
    !unsupported && !granted && status !== 'unavailable' && !(status === 'denied' && platform === 'apple_health');
  const settingsName = platform === 'apple_health' ? 'Ajustes > Salud > Acceso a datos y dispositivos' : 'la app Health Connect';

  return (
    <View testID="health-card" className="mt-4 rounded-2xl bg-white p-4 dark:bg-gray-900">
      <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">{TITLES[platform]}</Text>
      {unsupported ? (
        <Text className="mt-2 text-base text-gray-600 dark:text-gray-400">
          La sincronización con Salud requiere una development build en iOS o Android (no funciona en web ni en Expo Go).
        </Text>
      ) : (
        <>
          <Text testID="health-status" className="mt-1 text-base text-gray-700 dark:text-gray-300">
            {STATUS_LABELS[status]}
          </Text>
          {status === 'unavailable' ? (
            <Text testID="health-unavailable-help" className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              {platform === 'health_connect'
                ? 'Instala o actualiza la app Health Connect desde Google Play y vuelve a abrir RepVault.'
                : 'Apple Salud no está disponible en este dispositivo.'}
            </Text>
          ) : null}
          {status === 'denied' ? (
            <Text testID="health-denied-help" className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              Para activarla, abre {settingsName} y permite que RepVault escriba entrenamientos.
            </Text>
          ) : null}
          {status === 'denied' ? (
            <Pressable
              testID="health-open-settings-button"
              accessibilityRole="button"
              onPress={() => void openHealthSettings()}
              className="mt-2 min-h-12 items-center justify-center rounded-xl border border-blue-600 active:opacity-70">
              <Text className="text-base font-bold text-blue-600 dark:text-blue-400">Abrir ajustes</Text>
            </Pressable>
          ) : null}
          {canConnect ? (
            <Pressable
              testID="health-connect-button"
              accessibilityRole="button"
              accessibilityLabel="Conectar"
              onPress={() => void connectHealth()}
              className="mt-3 min-h-14 items-center justify-center rounded-xl bg-blue-600 active:opacity-70">
              <Text className="text-lg font-bold text-white">Conectar</Text>
            </Pressable>
          ) : null}
          <View className="mt-4 min-h-12 flex-row items-center justify-between">
            <Text className="mr-3 flex-1 text-base text-gray-900 dark:text-gray-100">
              Sincronizar entrenamientos automáticamente
            </Text>
            <Switch
              testID="health-autosync-switch"
              accessibilityLabel="Sincronizar entrenamientos automáticamente"
              value={autoSyncEnabled}
              onValueChange={toggleAutoSync}
              disabled={!granted}
            />
          </View>
          <Text testID="health-last-sync" className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {lastSyncAt !== null ? `Última sincronización: ${formatDateTime(lastSyncAt)}` : 'Aún no se ha sincronizado nada'}
          </Text>
        </>
      )}
    </View>
  );
}
