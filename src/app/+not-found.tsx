import { Link, Stack } from 'expo-router';
import { Text, View } from 'react-native';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <View className="flex-1 items-center justify-center bg-gray-100 p-6 dark:bg-black">
        <Text className="text-xl font-bold text-gray-900 dark:text-gray-100">Esta pantalla no existe.</Text>
        <Link href="/" className="mt-4 py-4">
          <Text className="text-base font-semibold text-indigo-600 dark:text-indigo-300">Ir al inicio</Text>
        </Link>
      </View>
    </>
  );
}
