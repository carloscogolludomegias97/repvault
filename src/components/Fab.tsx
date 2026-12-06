import { Pressable, Text } from 'react-native';

interface FabProps {
  onPress: () => void;
  accessibilityLabel: string;
  testID?: string;
}

export function Fab({ onPress, accessibilityLabel, testID }: FabProps) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="absolute bottom-6 right-6 h-16 w-16 items-center justify-center rounded-full bg-indigo-600 shadow-lg active:bg-indigo-700">
      <Text className="text-4xl font-light leading-10 text-white">+</Text>
    </Pressable>
  );
}
