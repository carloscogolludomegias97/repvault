import { Text, View } from 'react-native';

interface PlaceholderScreenProps {
  title: string;
  phase: number;
}

export function PlaceholderScreen({ title, phase }: PlaceholderScreenProps) {
  return (
    <View className="flex-1 items-center justify-center bg-gray-100 p-6 dark:bg-black">
      <View className="w-full max-w-sm items-center rounded-2xl bg-white p-8 dark:bg-gray-900">
        <Text className="text-2xl font-bold text-gray-900 dark:text-gray-100">{title}</Text>
        <Text className="mt-2 text-center text-base text-gray-600 dark:text-gray-400">
          Disponible en la Fase {phase}
        </Text>
      </View>
    </View>
  );
}
