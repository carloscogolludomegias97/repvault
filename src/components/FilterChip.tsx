import { Pressable, Text } from 'react-native';

interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}

export function FilterChip({ label, selected, onPress, testID }: FilterChipProps) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      className={`mr-2 min-h-12 justify-center rounded-full border px-5 ${
        selected
          ? 'border-indigo-600 bg-indigo-600'
          : 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800'
      }`}>
      <Text
        className={`text-base font-semibold ${
          selected ? 'text-white' : 'text-gray-900 dark:text-gray-100'
        }`}>
        {label}
      </Text>
    </Pressable>
  );
}
