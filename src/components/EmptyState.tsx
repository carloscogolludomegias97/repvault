import { Text, View } from 'react-native';

interface EmptyStateProps {
  title: string;
  message?: string;
  testID?: string;
}

export function EmptyState({ title, message, testID }: EmptyStateProps) {
  return (
    <View testID={testID} className="flex-1 items-center justify-center p-8">
      <Text className="text-center text-xl font-bold text-gray-900 dark:text-gray-100">{title}</Text>
      {message ? (
        <Text className="mt-2 text-center text-base text-gray-600 dark:text-gray-400">{message}</Text>
      ) : null}
    </View>
  );
}
