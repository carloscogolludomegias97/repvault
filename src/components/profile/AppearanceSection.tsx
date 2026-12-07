import { Text, View } from 'react-native';

import { FilterChip } from '@/components/FilterChip';
import { THEME_PREFERENCES, THEME_PREFERENCE_LABELS, useThemeStore } from '@/store/useThemeStore';

export function AppearanceSection() {
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);

  return (
    <View testID="profile-appearance" className="mt-4 rounded-2xl bg-white p-4 dark:bg-gray-900">
      <Text className="text-lg font-bold text-gray-900 dark:text-gray-100">Apariencia</Text>
      <Text className="mt-1 text-sm text-gray-600 dark:text-gray-400">
        Elige el modo claro u oscuro, o sigue el ajuste del dispositivo.
      </Text>
      <View className="mt-3 flex-row flex-wrap">
        {THEME_PREFERENCES.map((option) => (
          <View key={option} className="mb-2">
            <FilterChip
              testID={`theme-option-${option}`}
              label={THEME_PREFERENCE_LABELS[option]}
              selected={preference === option}
              onPress={() => setPreference(option)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}
