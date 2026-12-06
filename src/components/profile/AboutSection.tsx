import Constants from 'expo-constants';
import { Text, View } from 'react-native';

export function AboutSection() {
  const version = Constants.expoConfig?.version;
  return (
    <View testID="profile-about" className="mt-4 rounded-2xl bg-white p-4 dark:bg-gray-900">
      <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">RepVault</Text>
      {version ? (
        <Text testID="profile-version" className="text-sm text-gray-600 dark:text-gray-400">
          Versión {version}
        </Text>
      ) : null}
      <Text className="mt-2 text-base text-gray-700 dark:text-gray-300">
        Tus datos se guardan solo en este dispositivo (100% offline-first). La sincronización con Salud es opcional.
      </Text>
    </View>
  );
}
