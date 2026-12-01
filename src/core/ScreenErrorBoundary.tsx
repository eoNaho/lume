import { Component, type ErrorInfo, type ReactNode } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useLocale } from '@/core/i18n';
import { recordDiagnostic } from '@/core/diagnostics';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

const copy = {
  pt: ['Não foi possível abrir esta tela', 'Tente novamente ou volte para a tela anterior.', 'Tentar novamente', 'Voltar'],
  en: ['Could not open this screen', 'Try again or return to the previous screen.', 'Try again', 'Go back'],
  es: ['No se pudo abrir esta pantalla', 'Inténtalo de nuevo o vuelve a la pantalla anterior.', 'Reintentar', 'Volver'],
} as const;

function Recovery({ retry }: { retry: () => void }) {
  const { c } = useTheme();
  const navigation = useNavigation();
  const [title, message, retryLabel, backLabel] = copy[useLocale()];
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 16, backgroundColor: c.bg }} accessibilityLiveRegion="polite">
      <Text variant="title">{title}</Text>
      <Text variant="body" color="dim">{message}</Text>
      <Button label={retryLabel} variant="accent" onPress={retry} />
      {navigation.canGoBack() ? <Button label={backLabel} variant="ghost" onPress={() => navigation.goBack()} /> : null}
    </View>
  );
}

export class ScreenErrorBoundary extends Component<{ children: ReactNode; name: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: Error, info: ErrorInfo) {
    void recordDiagnostic(`tela: ${this.props.name}`, new Error(`${error.message}\n${info.componentStack ?? ''}`));
  }

  render() {
    return this.state.failed ? <Recovery retry={() => this.setState({ failed: false })} /> : this.props.children;
  }
}
