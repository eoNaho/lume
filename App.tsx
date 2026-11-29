import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { Newsreader_400Regular, Newsreader_400Regular_Italic } from '@expo-google-fonts/newsreader';
import { boot } from '@/core/boot';
import { AppShell } from '@/core/AppShell';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/Text';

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
  const [fontsReady] = useFonts({
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
  });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    boot()
      .then(() => setReady(true))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if ((fontsReady && ready) || error) void SplashScreen.hideAsync();
  }, [fontsReady, ready, error]);

  if (error) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center', padding: 28 }}>
        <Text style={{ color: '#EDE7DE', fontSize: 16 }}>Não foi possível iniciar o app.</Text>
        <Text style={{ color: '#9A968F', marginTop: 8 }}>{error}</Text>
      </View>
    );
  }
  if (!fontsReady || !ready) return <View style={{ flex: 1, backgroundColor: '#000' }} />;

  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}
