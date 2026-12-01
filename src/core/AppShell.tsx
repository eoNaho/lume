import { NavigationContainer, DarkTheme, DefaultTheme, type Theme as NavTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useMemo } from 'react';
import { useTheme } from '@/theme/useTheme';
import { useT } from '@/core/i18n';
import { ToastHost } from '@/ui/Toast';
import { FloatingTabBar } from './FloatingTabBar';
import { registry } from './registry';
import { Slot } from './Slot';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function Tabs() {
  const { c } = useTheme();
  const t = useT();
  const tabs = registry.tabs();
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
    >
      {tabs.map((tab) => (
        <Tab.Screen key={tab.name} name={tab.name} component={tab.component} options={{ title: tab.titleKey ? t(tab.titleKey) : tab.title }} />
      ))}
    </Tab.Navigator>
  );
}

/**
 * Monta a navegação inteira a partir do registro de módulos.
 * Nada aqui conhece telas específicas: abas e telas empilhadas vêm dos manifestos.
 */
export function AppShell() {
  const { c, accent, isLight } = useTheme();
  const screens = registry.screens();

  const navTheme = useMemo<NavTheme>(() => {
    const base = isLight ? DefaultTheme : DarkTheme;
    return {
      ...base,
      colors: { ...base.colors, background: c.bg, card: c.bg, text: c.text, border: c.border, primary: accent, notification: accent },
    };
  }, [c, accent, isLight]);

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        {screens.map((s) => (
          <Stack.Screen key={s.name} name={s.name} component={s.component} options={{ animation: s.animation ?? 'slide_from_right' }} />
        ))}
      </Stack.Navigator>
      <Slot name="app.background" />
      <ToastHost />
    </NavigationContainer>
  );
}
