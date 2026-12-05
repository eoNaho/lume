import { Image, View, type ImageSourcePropType } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { shelfBadgeColor, type RowState } from './logic';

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

/** Linha editorial limpa de livro avulso nas listas do servidor (alinhada aos cards de série). */
export function BookRow({ cover, title, subtitle, meta, state, locked, unavailable, onDownload, onOpen, onCancel, onRemove }: Props) {
  const { c, accent, isLight } = useTheme();
  const t = useT();
  const shelfGreen = shelfBadgeColor(isLight);
  const barPct = state.kind === 'busy' ? Math.max(12, state.pct ?? 42) : 0;

  return (
    <View
      accessible={false}
      style={{
        flexDirection: 'row',
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
        alignItems: 'center',
      }}
    >
      {cover ? (
        <Image
          accessible={false}
          source={cover as ImageSourcePropType}
          resizeMode="cover"
          style={{ width: 50, height: 70, borderRadius: 8, backgroundColor: c.surface3 }}
        />
      ) : (
        <View
          style={{
            width: 50,
            height: 70,
            borderRadius: 8,
            backgroundColor: c.surface3,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="shelf" size={20} color={c.faint} stroke={1.6} />
        </View>
      )}

      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body" weight={700} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" color="dim" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Text variant="caption" color="faint" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        {state.kind === 'busy' ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('serverLibrary.a11y.cancelDownload', { title })}
            onPress={onCancel}
            style={{ minHeight: 44, justifyContent: 'center', alignItems: 'flex-end', gap: 4, minWidth: 82 }}
          >
            <View style={{ width: 82, height: 5, borderRadius: 3, backgroundColor: c.surface3, overflow: 'hidden' }}>
              <View style={{ width: `${barPct}%`, height: '100%', borderRadius: 3, backgroundColor: accent }} />
            </View>
            <Text variant="caption" color="dim" numberOfLines={1}>
              {state.pct !== null ? `${state.pct}%` : state.label}
            </Text>
          </PressableScale>
        ) : state.kind === 'open' ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('serverLibrary.a11y.openBook', { title })}
            onPress={onOpen}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 }}
          >
            <Icon name="check" size={15} color={shelfGreen} stroke={2.4} />
            <Text variant="small" weight={600} color={shelfGreen}>
              {t('serverLibrary.onShelf')}
            </Text>
          </PressableScale>
        ) : locked ? (
          <Text variant="caption" color="faint" align="center" style={{ maxWidth: 72 }}>
            {t('serverLibrary.adminOnly')}
          </Text>
        ) : unavailable ? (
          <Text variant="caption" color="faint" align="center" style={{ maxWidth: 84 }}>
            {t('serverLibrary.noPublicDownload')}
          </Text>
        ) : (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('serverLibrary.a11y.downloadBook', { title })}
            onPress={onDownload}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: c.surface2,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="download" size={18} color={c.text} stroke={2} />
            </View>
          </PressableScale>
        )}

        {onRemove && state.kind !== 'busy' ? (
          <IconButton icon="more" label={t('serverLibrary.a11y.catalogOptions', { title })} tone="ghost" onPress={onRemove} />
        ) : null}
      </View>
    </View>
  );
}
