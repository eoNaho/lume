import { useEffect, useMemo, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { WidgetPreview, requestPinWidget } from 'react-native-android-widget';
import { useT, type MessageKey } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useNav } from '@/core/routes';
import type { RecommendedBook } from '@/data/discover/types';
import { docStore } from '@/data/docStore';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import type { ReadingProgress } from '@/domain/progress';
import type { Book, ReadingSession } from '@/domain/types';
import { THEMES_COLLECTION } from '@/theme/custom';
import type { ThemePack } from '@/theme/packs';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { advanceRecommendationIndex, buildWidgetBundle, readCachedRecommendations, readRecommendationIndex } from './data';
import { WIDGET_NAMES, type LumeWidgetName } from './model';
import { renderWidgetByName } from './render';
import { refreshAllWidgets } from './task';

declare module '@/core/routes' {
  interface RouteMap {
    Widgets: Record<string, never>;
  }
}

type SizePreset = 'compact' | 'standard' | 'expanded';

interface WidgetMeta {
  name: LumeWidgetName;
  sizeTag: string;
  labelKey: MessageKey;
  hintKey: MessageKey;
  width: number;
  height: number;
}

const PRESETS: readonly { id: SizePreset; key: MessageKey }[] = [
  { id: 'compact', key: 'widget.size.compact' },
  { id: 'standard', key: 'widget.size.standard' },
  { id: 'expanded', key: 'widget.size.expanded' },
];

/** Galeria interativa com prévia fiel e adaptiva dos 7 widgets Android + fixar com 1 toque. */
export function WidgetsScreen() {
  const nav = useNav();
  const t = useT();
  const { c, accent } = useTheme();
  const { width: screenW } = useWindowDimensions();

  const books = useDocs<Book>(COLL.books);
  const progress = useDocs<ReadingProgress>(COLL.progress);
  const sessions = useDocs<ReadingSession>(COLL.sessions);
  const themes = useDocs<ThemePack>(THEMES_COLLECTION);
  const prefs = usePrefs((s) => s.prefs);

  const [preset, setPreset] = useState<SizePreset>('standard');
  const [recs, setRecs] = useState<RecommendedBook[]>([]);
  const [recIndex, setRecIndex] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.all([readCachedRecommendations(docStore), readRecommendationIndex(docStore)]).then(([items, idx]) => {
      if (!active) return;
      setRecs(items);
      setRecIndex(idx);
    });
    return () => {
      active = false;
    };
  }, [books.length]);

  const bundle = useMemo(
    () => buildWidgetBundle(docStore, recs, recIndex),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [books, progress, sessions, themes, prefs, recs, recIndex],
  );

  const fullW = Math.min(356, Math.max(296, Math.round(screenW - 44)));
  const halfW = Math.floor((fullW - 12) / 2);

  const items: WidgetMeta[] =
    preset === 'compact'
      ? [
          { name: WIDGET_NAMES.reading, sizeTag: '4×1', labelKey: 'widget.item.reading', hintKey: 'widget.item.readingHint', width: fullW, height: 108 },
          { name: WIDGET_NAMES.goal, sizeTag: '2×1', labelKey: 'widget.item.goal', hintKey: 'widget.item.goalHint', width: Math.round((fullW - 12) * 0.65), height: 96 },
          { name: WIDGET_NAMES.shortcut, sizeTag: '1×1', labelKey: 'widget.item.shortcut', hintKey: 'widget.item.shortcutHint', width: 72, height: 72 },
          { name: WIDGET_NAMES.queue, sizeTag: '3×1', labelKey: 'widget.item.queue', hintKey: 'widget.item.queueHint', width: Math.round(fullW * 0.74), height: 96 },
          { name: WIDGET_NAMES.recommend, sizeTag: '4×1', labelKey: 'widget.item.recommend', hintKey: 'widget.item.recommendHint', width: fullW, height: 112 },
          { name: WIDGET_NAMES.streak, sizeTag: '2×1', labelKey: 'widget.item.streak', hintKey: 'widget.item.streakHint', width: Math.min(142, halfW), height: 94 },
          { name: WIDGET_NAMES.monthStats, sizeTag: '2×1', labelKey: 'widget.item.monthStats', hintKey: 'widget.item.monthStatsHint', width: Math.min(142, halfW), height: 94 },
        ]
      : preset === 'expanded'
        ? [
            { name: WIDGET_NAMES.reading, sizeTag: '4×3', labelKey: 'widget.item.reading', hintKey: 'widget.item.readingHint', width: fullW, height: 220 },
            { name: WIDGET_NAMES.goal, sizeTag: '3×2', labelKey: 'widget.item.goal', hintKey: 'widget.item.goalHint', width: Math.round(fullW * 0.6), height: 204 },
            { name: WIDGET_NAMES.shortcut, sizeTag: '2×1', labelKey: 'widget.item.shortcut', hintKey: 'widget.item.shortcutHint', width: Math.round(fullW * 0.36), height: 76 },
            { name: WIDGET_NAMES.queue, sizeTag: '4×2', labelKey: 'widget.item.queue', hintKey: 'widget.item.queueHint', width: fullW, height: 160 },
            { name: WIDGET_NAMES.recommend, sizeTag: '4×3', labelKey: 'widget.item.recommend', hintKey: 'widget.item.recommendHint', width: fullW, height: 224 },
            { name: WIDGET_NAMES.streak, sizeTag: '4×1', labelKey: 'widget.item.streak', hintKey: 'widget.item.streakHint', width: fullW, height: 120 },
            { name: WIDGET_NAMES.monthStats, sizeTag: '4×1', labelKey: 'widget.item.monthStats', hintKey: 'widget.item.monthStatsHint', width: fullW, height: 120 },
          ]
        : [
            { name: WIDGET_NAMES.reading, sizeTag: '4×2', labelKey: 'widget.item.reading', hintKey: 'widget.item.readingHint', width: fullW, height: 168 },
            { name: WIDGET_NAMES.goal, sizeTag: '2×2', labelKey: 'widget.item.goal', hintKey: 'widget.item.goalHint', width: Math.min(180, Math.round(fullW * 0.56)), height: 168 },
            { name: WIDGET_NAMES.shortcut, sizeTag: '1×1', labelKey: 'widget.item.shortcut', hintKey: 'widget.item.shortcutHint', width: 98, height: 98 },
            { name: WIDGET_NAMES.queue, sizeTag: '4×1', labelKey: 'widget.item.queue', hintKey: 'widget.item.queueHint', width: fullW, height: 112 },
            { name: WIDGET_NAMES.recommend, sizeTag: '4×2', labelKey: 'widget.item.recommend', hintKey: 'widget.item.recommendHint', width: fullW, height: 172 },
            { name: WIDGET_NAMES.streak, sizeTag: '2×1', labelKey: 'widget.item.streak', hintKey: 'widget.item.streakHint', width: halfW, height: 104 },
            { name: WIDGET_NAMES.monthStats, sizeTag: '2×1', labelKey: 'widget.item.monthStats', hintKey: 'widget.item.monthStatsHint', width: halfW, height: 104 },
          ];

  const pin = async (item: WidgetMeta) => {
    if (Platform.OS !== 'android') {
      toast.show(t('widget.pinUnsupported'));
      return;
    }
    try {
      const ok = await requestPinWidget({ widgetName: item.name });
      toast.show(ok ? t('widget.pinSent', { name: t(item.labelKey) }) : t('widget.pinManual'));
    } catch {
      toast.show(t('widget.pinManual'));
    }
  };

  const handleWidgetClick = async (name: LumeWidgetName, clickActionData?: Record<string, unknown>) => {
    if (name === WIDGET_NAMES.recommend && clickActionData?.action === 'NEXT_REC') {
      const next = await advanceRecommendationIndex(docStore);
      setRecIndex(next);
      void refreshAllWidgets();
    }
  };

  const renderCard = (item: WidgetMeta, compact = false, flexGrow = 1) => (
    <View key={`${item.name}-${preset}`} style={{ flex: compact ? flexGrow : undefined, gap: 8, alignItems: compact ? 'center' : 'stretch' }}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        {Platform.OS === 'android' ? (
          <WidgetPreview
            key={`${item.name}-${preset}-${item.width}x${item.height}`}
            width={item.width}
            height={item.height}
            onClick={(ev) => {
              void handleWidgetClick(item.name, ev.clickActionData);
            }}
            renderWidget={({ width, height }) => renderWidgetByName(item.name, bundle, { width, height })}
          />
        ) : (
          <View
            style={{
              width: item.width,
              height: item.height,
              borderRadius: 22,
              backgroundColor: c.surface2,
              borderWidth: 1,
              borderColor: c.border,
              alignItems: 'center',
              justifyContent: 'center',
              padding: 12,
            }}
          >
            <Text variant="small" color="dim" style={{ textAlign: 'center' }}>
              {t('widget.pinUnsupported')}
            </Text>
          </View>
        )}
      </View>

      <View
        style={{
          width: compact ? '100%' : fullW,
          alignSelf: 'center',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text variant="caption" weight={700} numberOfLines={1}>
            {compact ? t(item.labelKey) : `${t(item.labelKey)} · ${item.sizeTag}`}
          </Text>
          <Text variant="small" color="dim" numberOfLines={1}>
            {compact ? item.sizeTag : t(item.hintKey)}
          </Text>
        </View>
        <PressableScale
          accessibilityLabel={t('widget.pinAction', { name: t(item.labelKey) })}
          onPress={() => void pin(item)}
          style={{
            minHeight: 44,
            minWidth: compact ? 44 : 84,
            paddingHorizontal: compact ? 10 : 12,
            borderRadius: 22,
            backgroundColor: c.surface2,
            borderWidth: 1,
            borderColor: c.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
          }}
        >
          <Icon name="plus" size={14} color={accent} stroke={2.4} />
          {!compact ? (
            <Text variant="caption" weight={800} color={c.text}>
              {t('widget.add')}
            </Text>
          ) : null}
        </PressableScale>
      </View>
    </View>
  );

  return (
    <Screen glow="right" contentStyle={{ gap: 18 }}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <View style={{ flex: 1 }}>
          <Text variant="display" size={32}>{t('widget.galleryTitle')}</Text>
          <Text variant="small" color="dim">{t('widget.gallerySubtitle')}</Text>
        </View>
      </Reveal>

      {/* Seletor de tamanho adaptivo (testa os breakpoints reais de redimensionamento do Android) */}
      <Reveal i={1} style={{ flexDirection: 'row', gap: 8 }}>
        {PRESETS.map((p) => {
          const on = preset === p.id;
          return (
            <PressableScale
              key={p.id}
              accessibilityState={{ selected: on }}
              onPress={() => setPreset(p.id)}
              style={{
                flex: 1,
                minHeight: 44,
                borderRadius: 22,
                backgroundColor: on ? accent : c.surface2,
                borderWidth: 1,
                borderColor: on ? accent : c.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="caption" weight={800} color={on ? c.onAccent : c.text}>
                {t(p.key)}
              </Text>
            </PressableScale>
          );
        })}
      </Reveal>

      {/* Leitura atual */}
      <Reveal i={2}>{renderCard(items[0])}</Reveal>

      {/* Meta diária + Atalho */}
      <Reveal i={3} style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        {renderCard(items[1], true, preset === 'compact' ? 2 : 1)}
        {renderCard(items[2], true, 1)}
      </Reveal>

      {/* Próximas leituras */}
      <Reveal i={4}>{renderCard(items[3])}</Reveal>

      {/* Recomendações */}
      <Reveal i={5}>{renderCard(items[4])}</Reveal>

      {/* Sequência + Estatísticas (lado a lado no padrão/compacto, empilhados largos no expandido) */}
      {preset === 'expanded' ? (
        <>
          <Reveal i={6}>{renderCard(items[5])}</Reveal>
          <Reveal i={7}>{renderCard(items[6])}</Reveal>
        </>
      ) : (
        <Reveal i={6} style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          {renderCard(items[5], true)}
          {renderCard(items[6], true)}
        </Reveal>
      )}

      <Reveal i={8} style={{ borderRadius: 18, padding: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border }}>
        <Text variant="small" color="dim">{t('widget.galleryTip')}</Text>
      </Reveal>
    </Screen>
  );
}
