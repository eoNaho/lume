import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatNumber, useLocale, useT } from '@/core/i18n';
import type { ReaderTheme } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { edgePad } from '@/ui/layout';
import { Text } from '@/ui/Text';
import { formatClock } from './clock';

/**
 * Moldura do leitor (barra de cima, "Voltar ao texto" e rodapé). Só desenha: o estado da sessão de leitura
 * fica em ReaderScreen. No modo imersivo, sobra só o espaço da área segura.
 */

export function ReaderTopBar(props: {
  immersive: boolean;
  title: string;
  author: string;
  theme: ReaderTheme;
  onBack: () => void;
  onNavigate: () => void;
  onSettings: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { immersive, title, author, theme, onBack, onNavigate, onSettings } = props;
  if (immersive) return <View style={{ height: insets.top }} />;
  return (
    <View
      style={{
        paddingTop: insets.top + 8,
        paddingLeft: edgePad(insets.left),
        paddingRight: edgePad(insets.right),
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <IconButton icon="back" label={t('common.back')} onPress={onBack} tone="ghost" color={theme.fg} size={44} />
      <View style={{ alignItems: 'center', flex: 1 }}>
        <Text variant="label" color={theme.sub} numberOfLines={1}>{title}</Text>
        <Text variant="small" weight={700} color={theme.fg} numberOfLines={1}>{author}</Text>
      </View>
      <PressableScale
        accessibilityLabel={t('reader.a11y.navigate')}
        onPress={onNavigate}
        style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.chip, marginRight: 8 }}
      >
        <Icon name="bookmark" size={19} color={theme.fg} />
      </PressableScale>
      <PressableScale
        accessibilityLabel={t('reader.a11y.settings')}
        onPress={onSettings}
        style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.chip }}
      >
        <Text style={{ fontWeight: '700', fontSize: 17, color: theme.fg }}>Aa</Text>
      </PressableScale>
    </View>
  );
}

/** Enquanto se consulta uma referência interna (nota, outro capítulo), volta para onde se estava lendo. */
export function ReferenceReturn({ theme, onPress }: { theme: ReaderTheme; onPress: () => void }) {
  const t = useT();
  return (
    <PressableScale
      onPress={onPress}
      style={{ alignSelf: 'center', minHeight: 44, marginVertical: 4, paddingHorizontal: 16, borderRadius: 22, backgroundColor: theme.chip, flexDirection: 'row', gap: 8, alignItems: 'center' }}
    >
      <Icon name="back" size={16} color={theme.fg} />
      <Text variant="small" weight={700} color={theme.fg}>{t('reader.reference.back')}</Text>
    </PressableScale>
  );
}

/** Rodapé: barra de progresso, tempo da sessão, página, ritmo e o atalho do lembrete. */
export function ReaderFooter(props: {
  immersive: boolean;
  theme: ReaderTheme;
  read: number;
  pages: number;
  elapsed: number;
  paused: boolean;
  /** Páginas por minuto; sem ritmo conhecido, não mostra a linha de ritmo. */
  speed: number | null | undefined;
  remainingMin: number | undefined;
  /** O tempo restante é do capítulo (EPUB) e não do livro. */
  remainingIsChapter: boolean;
  consultingReference: boolean;
  hasReminder: boolean;
  onReminder: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const { immersive, theme, read, pages, elapsed, paused, speed, remainingMin, remainingIsChapter, consultingReference, hasReminder, onReminder } = props;
  if (immersive) return <View style={{ height: insets.bottom }} />;
  return (
    <View style={{ paddingLeft: edgePad(insets.left), paddingRight: edgePad(insets.right), paddingBottom: insets.bottom + 18 }}>
      <View style={{ height: 3, borderRadius: 3, backgroundColor: theme.chip }}>
        <View style={{ height: 3, borderRadius: 3, width: `${pages > 0 ? Math.min(100, Math.round((read / pages) * 100)) : 0}%`, backgroundColor: theme.fg }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
        <Text
          variant="small"
          color={theme.sub}
          accessibilityLabel={t(paused ? 'reader.a11y.sessionTimePaused' : 'reader.a11y.sessionTime', { time: formatClock(elapsed) })}
        >
          {formatClock(elapsed)}{paused ? t('reader.paused') : ''}
        </Text>
        <Text variant="small" color={theme.sub}>{t('reader.pageOfTotal', { page: read, total: pages })}</Text>
      </View>
      {speed && !consultingReference ? <Text variant="caption" color={theme.sub} style={{ marginTop: 4 }}>
        {t('reader.pace', { n: formatNumber(Math.round(speed * 10) / 10, locale) })}
        {remainingMin ? t(remainingIsChapter ? 'reader.paceRemaining.chapter' : 'reader.paceRemaining.book', { n: remainingMin }) : ''}
      </Text> : null}
      <PressableScale onPress={onReminder} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
        <Text variant="small" color={theme.fg}>{hasReminder ? t('reader.reminder.edit') : t('reader.reminder.add')}</Text>
      </PressableScale>
    </View>
  );
}
