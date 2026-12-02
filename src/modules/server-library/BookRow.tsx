import { Image, View, type ImageSourcePropType } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Text } from '@/ui/Text';
import type { RowState } from './logic';

interface Props {
  /** Capa remota (com o login no cabeçalho) ou nada. */
  cover: ImageSourcePropType | { uri: string; headers: Record<string, string> } | null;
  title: string;
  subtitle: string;
  meta: string;
  state: RowState;
  /** Sem permissão para trazer da fonte (servidor só para admin). */
  locked?: boolean;
  unavailable?: boolean;
  onDownload: () => void;
  onOpen: () => void;
  onCancel?: () => void;
  onRemove?: () => void;
}

/** Uma linha de livro nas listas do servidor: capa, dados e o botão de baixar / abrir. */
export function BookRow({ cover, title, subtitle, meta, state, locked, unavailable, onDownload, onOpen, onCancel, onRemove }: Props) {
  const { c } = useTheme();
  const t = useT();
  return (
    <View
      accessible={false}
      style={{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.surface2, alignItems: 'center' }}
    >
      {cover ? (
        <Image accessible={false} source={cover as ImageSourcePropType} resizeMode="cover" style={{ width: 56, height: 84, borderRadius: 6, backgroundColor: c.surface3 }} />
      ) : (
        <View style={{ width: 56, height: 84, borderRadius: 6, backgroundColor: c.surface3, alignItems: 'center', justifyContent: 'center', padding: 4 }}>
          <Text variant="caption" color="faint" align="center" numberOfLines={3}>{title}</Text>
        </View>
      )}

      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body" weight={700} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text variant="small" color="dim" numberOfLines={1}>{subtitle}</Text> : null}
        {meta ? <Text variant="caption" color="faint" numberOfLines={1}>{meta}</Text> : null}
        {state.kind === 'busy' ? (
          <Text variant="caption" color="accent" weight={700} accessibilityLiveRegion="polite">
            {state.label}{state.pct !== null ? ` · ${state.pct}%` : '…'}
          </Text>
        ) : null}
      </View>

      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        {state.kind === 'busy' ? (
          onCancel ? <Button label={t('common.cancel')} accessibilityLabel={t('serverLibrary.a11y.cancelDownload', { title })} variant="ghost" size="sm" onPress={onCancel} /> : null
        ) : state.kind === 'open' ? (
          <Button label={t('common.open')} accessibilityLabel={t('serverLibrary.a11y.openBook', { title })} variant="ghost" size="sm" onPress={onOpen} />
        ) : locked ? (
          <Text variant="caption" color="faint" align="center" style={{ maxWidth: 72 }}>{t('serverLibrary.adminOnly')}</Text>
        ) : unavailable ? (
          <Text variant="caption" color="faint" align="center" style={{ maxWidth: 88 }}>{t('serverLibrary.noPublicDownload')}</Text>
        ) : (
          <Button label={t('serverLibrary.download')} accessibilityLabel={t('serverLibrary.a11y.downloadBook', { title })} icon="download" variant="accent" size="sm" onPress={onDownload} />
        )}
        {onRemove && state.kind !== 'busy' ? (
          <IconButton icon="more" label={t('serverLibrary.a11y.catalogOptions', { title })} tone="ghost" onPress={onRemove} />
        ) : null}
      </View>
    </View>
  );
}
