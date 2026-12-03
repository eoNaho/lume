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
import { ScreenErrorBoundary } from './ScreenErrorBoundary';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function Tabs() {
  const { c } = useTheme();
  const t = useT();
  const tabs = registry.tabs();
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      // aba escondida não re-renderiza: virar a página muda o progresso, e a Estante/Início por baixo do leitor
      // não precisam se redesenhar a cada página. Ao voltar, a tela lê o estado atual.
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, freezeOnBlur: true }}
    >
      {tabs.map((tab) => (
        <Tab.Screen key={tab.name} name={tab.name} options={{ title: tab.titleKey ? t(tab.titleKey) : tab.title }}>
          {() => <ScreenErrorBoundary name={tab.name}><tab.component /></ScreenErrorBoundary>}
        </Tab.Screen>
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
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, freezeOnBlur: true }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        {screens.map((s) => (
          <Stack.Screen key={s.name} name={s.name} options={{ animation: s.animation ?? 'slide_from_right' }}>
            {() => <ScreenErrorBoundary name={s.name}><s.component /></ScreenErrorBoundary>}
          </Stack.Screen>
        ))}
      </Stack.Navigator>
      <Slot name="app.background" />
      <ToastHost />
    </NavigationContainer>
  );
}
