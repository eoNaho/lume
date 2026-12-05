import { useState } from 'react';
import { Image, View, type ImageSourcePropType } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { shelfBadgeColor, type RowState } from './logic';

const INITIAL_EDITIONS = 3;

export interface SeriesEditionRowData {
  key: string;
  label: string;
  title: string;
  state: RowState;
  locked?: boolean;
  unavailable?: boolean;
  onDownload: () => void;
  onOpen: () => void;
  onCancel?: () => void;
}

interface Props {
  cover: ImageSourcePropType | { uri: string; headers: Record<string, string> } | null;
  title: string;
  subtitle: string;
  editions: readonly SeriesEditionRowData[];
  defaultExpanded?: boolean;
  onDownloadAll?: () => void;
}

/** Card expansível de série (HQ Now, MangaDex ou catálogo) com edições agrupadas, status e download em lote. */
export function SeriesGroupCard({ cover, title, subtitle, editions, defaultExpanded = false, onDownloadAll }: Props) {
  const t = useT();
  const { c, accent, isLight } = useTheme();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showAll, setShowAll] = useState(false);

  const visible = showAll ? editions : editions.slice(0, INITIAL_EDITIONS);
  const remaining = Math.max(0, editions.length - INITIAL_EDITIONS);
  const hasPending = editions.some((e) => e.state.kind === 'download' && !e.locked && !e.unavailable);
  const allOnShelf = editions.length > 0 && editions.every((e) => e.state.kind === 'open');
  const shelfGreen = shelfBadgeColor(isLight);

  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.border, paddingBottom: expanded ? 6 : 0 }}>
      {/* Cabeçalho da série */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={t('serverLibrary.series.toggle', { title })}
          onPress={() => setExpanded((v) => !v)}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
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

          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="body" weight={700} numberOfLines={2}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="small" color="dim" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </PressableScale>

        {expanded ? (
          hasPending && onDownloadAll ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t('serverLibrary.series.downloadAll', { title })}
              onPress={onDownloadAll}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="download" size={20} color={c.onAccent} stroke={2.1} />
            </PressableScale>
          ) : allOnShelf ? (
            <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={20} color={shelfGreen} stroke={2.4} />
            </View>
          ) : (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t('serverLibrary.series.toggle', { title })}
              onPress={() => setExpanded(false)}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="chevronDown" size={18} color={c.dim} />
            </PressableScale>
          )
        ) : (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('serverLibrary.series.toggle', { title })}
            onPress={() => setExpanded(true)}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="chevronRight" size={18} color={c.dim} />
          </PressableScale>
        )}
      </View>

      {/* Lista de edições expandida */}
      {expanded ? (
        <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingLeft: 62 }}>
          {visible.map((ed, idx) => {
            const isLast = idx === visible.length - 1 && remaining === 0;
            const barPct = ed.state.kind === 'busy' ? Math.max(12, ed.state.pct ?? 42) : 0;
            return (
              <View
                key={ed.key}
                style={{
                  minHeight: 52,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  borderBottomWidth: isLast ? 0 : 1,
                  borderBottomColor: c.border,
                }}
              >
                <Text variant="body" weight={700} numberOfLines={1} style={{ flex: 1 }}>
                  {ed.label}
                </Text>

                {ed.state.kind === 'open' ? (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={t('serverLibrary.a11y.openBook', { title: ed.title })}
                    onPress={ed.onOpen}
                    style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 }}
                  >
                    <Icon name="check" size={15} color={shelfGreen} stroke={2.4} />
                    <Text variant="small" weight={600} color={shelfGreen}>
                      {t('serverLibrary.onShelf')}
                    </Text>
                  </PressableScale>
                ) : ed.state.kind === 'busy' ? (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={t('serverLibrary.a11y.cancelDownload', { title: ed.title })}
                    onPress={ed.onCancel}
                    style={{ minHeight: 44, justifyContent: 'center', alignItems: 'flex-end', gap: 3, minWidth: 88 }}
                  >
                    <View style={{ width: 88, height: 5, borderRadius: 3, backgroundColor: c.surface3, overflow: 'hidden' }}>
                      <View style={{ width: `${barPct}%`, height: '100%', borderRadius: 3, backgroundColor: accent }} />
                    </View>
                  </PressableScale>
                ) : ed.locked ? (
                  <Text variant="caption" color="faint">
                    {t('serverLibrary.adminOnly')}
                  </Text>
                ) : ed.unavailable ? (
                  <Text variant="caption" color="faint">
                    {t('serverLibrary.noPublicDownload')}
                  </Text>
                ) : (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={t('serverLibrary.a11y.downloadBook', { title: ed.title })}
                    onPress={ed.onDownload}
                    style={{
                      width: 44,
                      height: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        backgroundColor: c.surface2,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name="download" size={18} color={c.text} stroke={2} />
                    </View>
                  </PressableScale>
                )}
              </View>
            );
          })}

          {remaining > 0 ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={
                showAll ? t('serverLibrary.series.showLess') : t('serverLibrary.series.showMore', { n: remaining })
              }
              onPress={() => setShowAll((v) => !v)}
              style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Text variant="small" color="dim" weight={600}>
                {showAll ? t('serverLibrary.series.showLess') : t('serverLibrary.series.showMore', { n: remaining })}
              </Text>
              <View style={{ transform: [{ rotate: showAll ? '180deg' : '0deg' }] }}>
                <Icon name="chevronDown" size={14} color={c.dim} />
              </View>
            </PressableScale>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
