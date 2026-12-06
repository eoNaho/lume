import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { boot } from '@/core/boot';
import { AppShell } from '@/core/AppShell';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/Button';

void SplashScreen.preventAutoHideAsync();

function Root() {
  const { c, isLight } = useTheme();
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.bg);
  }, [c.bg]);
  return (
    <>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      <AppShell />
    </>
  );
}

export default function App() {
  const t = useT();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    boot()
      .then(() => setReady(true))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [attempt]);

  useEffect(() => {
    if (ready || error) void SplashScreen.hideAsync();
  }, [ready, error]);

  if (error) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center', padding: 28 }}>
        <Text style={{ color: '#EDE7DE', fontSize: 16 }}>{t('shell.bootError')}</Text>
        <Text style={{ color: '#9A968F', marginTop: 8 }}>{error}</Text>
        <Button label={t('common.retry')} variant="light" style={{ alignSelf: 'flex-start', marginTop: 16 }} onPress={() => { setError(null); setAttempt((n) => n + 1); }} />
      </View>
    );
  }
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#000' }} />;

  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}
