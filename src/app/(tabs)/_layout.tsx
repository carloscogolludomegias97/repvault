import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';
import type { ComponentProps } from 'react';

import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import { useColorScheme } from '@/components/useColorScheme';

type SymbolName = ComponentProps<typeof SymbolView>['name'];

function TabIcon({ name, color }: { name: SymbolName; color: ColorValue }) {
  return <SymbolView name={name} tintColor={color} size={28} />;
}

const TINT_LIGHT = '#4f46e5';
const TINT_DARK = '#a5b4fc';

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colorScheme === 'dark' ? TINT_DARK : TINT_LIGHT,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        // Disable the static render of the header on web to prevent a hydration error.
        headerShown: useClientOnlyValue(false, true),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Ejercicios',
          tabBarIcon: ({ color }) => (
            <TabIcon name={{ ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' }} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="routines"
        options={{
          title: 'Rutinas',
          tabBarIcon: ({ color }) => (
            <TabIcon name={{ ios: 'list.bullet.rectangle', android: 'list_alt', web: 'list_alt' }} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="workout"
        options={{
          title: 'Entrenar',
          tabBarIcon: ({ color }) => (
            <TabIcon name={{ ios: 'figure.strengthtraining.traditional', android: 'directions_run', web: 'directions_run' }} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarIcon: ({ color }) => (
            <TabIcon name={{ ios: 'person.fill', android: 'person', web: 'person' }} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
