import { ActivityIndicator, FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import type { DiscoverFeedMode, RecommendedBook } from '@/data/discover/types';
import { volumeOf } from '@/domain/series';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { VISUAL_TOKENS } from '@/visual-engine/tokens';
import { FeaturedBookCarousel, type FeaturedBannerItem } from './FeaturedBook';
import { RecommendationRail } from './RecommendationRail';

/**
 * Partes visuais da tela Explorar. Só desenham: o estado e a lógica ficam em ExploreScreen,
 * que passa tudo por props.
 */

/** Abas de curadoria: Para você | Novidades | Mais lidos. */
export function DiscoverTabs({ tab, onChange }: { tab: DiscoverFeedMode; onChange: (tab: DiscoverFeedMode) => void }) {
  const t = useT();
  const { c, isLight } = useTheme();
  const activePillBg = isLight ? VISUAL_TOKENS.colors.ink : VISUAL_TOKENS.colors.cream;
  const activePillFg = isLight ? VISUAL_TOKENS.colors.cream : VISUAL_TOKENS.colors.ink;
  const tabs: readonly { id: DiscoverFeedMode; label: string }[] = [
    { id: 'forYou', label: t('explore.discover.tabForYou') },
    { id: 'newest', label: t('explore.discover.tabNewest') },
    { id: 'topRated', label: t('explore.discover.tabTopRated') },
  ];
  return (
    <Reveal i={1} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
      {tabs.map((item) => {
        const active = item.id === tab;
        return (
          <PressableScale
            key={item.id}
            pressedScale={0.97}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (tab !== item.id) haptic.tap();
              onChange(item.id);
            }}
            style={{
              minHeight: 40,
              paddingHorizontal: 16,
              borderRadius: 20,
              justifyContent: 'center',
              backgroundColor: active ? activePillBg : 'transparent',
            }}
          >
            <Text variant="small" weight={active ? 700 : 500} color={active ? activePillFg : c.dim}>
              {item.label}
            </Text>
          </PressableScale>
        );
      })}
    </Reveal>
  );
}

/** Campo de busca que abre pelo ícone do cabeçalho. */
export function DiscoverSearchField({ query, onChange, autoFocus }: { query: string; onChange: (q: string) => void; autoFocus: boolean }) {
  const t = useT();
  const { c } = useTheme();
  return (
    <View style={{ marginTop: 12 }}>
      <View
        style={{
          height: 48,
          borderRadius: 24,
          backgroundColor: c.surface2,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 16,
          borderWidth: 1,
          borderColor: c.border,
        }}
      >
        <Icon name="search" size={18} color={c.dim} />
        <TextInput
          value={query}
          onChangeText={onChange}
          placeholder={t('explore.discover.searchPlaceholder')}
          placeholderTextColor={c.faint}
          accessibilityLabel={t('explore.searchLabel')}
          autoFocus={autoFocus}
          returnKeyType="search"
          style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 14 }}
        />
        {query.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('explore.discover.clear')} onPress={() => onChange('')} hitSlop={10}>
            <Icon name="close" size={16} color={c.dim} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Banner editorial em destaque, com os estados de carregando e de erro. */
export function FeaturedArea({ loading, items, error, onRetry }: { loading: boolean; items: FeaturedBannerItem[]; error: string | null | undefined; onRetry: () => void }) {
  const t = useT();
  const { c, accent } = useTheme();
  return (
    <Reveal i={2} style={{ marginTop: 14 }}>
      {loading && items.length === 0 ? (
        <View
          style={{
            height: VISUAL_TOKENS.metrics.bannerHeight,
            borderRadius: VISUAL_TOKENS.radius.banner,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: 20,
          }}
        >
          <ActivityIndicator color={accent} />
          <Text variant="small" color="dim">
            {t('explore.discover.loading')}
          </Text>
        </View>
      ) : items.length > 0 ? (
        <FeaturedBookCarousel items={items} />
      ) : error ? (
        <View
          style={{
            minHeight: 160,
            borderRadius: VISUAL_TOKENS.radius.banner,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            padding: 20,
            justifyContent: 'center',
            gap: 10,
          }}
        >
          <Text variant="title">{t('explore.discover.unavailableTitle')}</Text>
          <Text variant="small" color="dim">
            {error}
          </Text>
          <Button label={t('updates.retry')} variant="accent" size="sm" style={{ alignSelf: 'flex-start' }} onPress={onRetry} />
        </View>
      ) : null}
    </Reveal>
  );
}

/** Vitrine principal de recomendações, com título, contagem ou "limpar", esqueleto e estado vazio. */
export function MainRail(props: {
  title: string;
  items: RecommendedBook[];
  loading: boolean;
  filtered: boolean;
  /** Há algo para limpar no estado vazio (tópico, gênero ou busca, mesmo curta). */
  canClear: boolean;
  error: string | null | undefined;
  onSelect: (rec: RecommendedBook) => void;
  onClear: () => void;
  onRetry: () => void;
}) {
  const t = useT();
  const { c, accent } = useTheme();
  const { title, items, loading, filtered, canClear, error, onSelect, onClear, onRetry } = props;
  return (
    <View style={{ marginTop: 20 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8 }}>
        <Text variant="title" style={{ flex: 1 }}>
          {title}
        </Text>
        {filtered ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('explore.discover.clear')}
            onPress={onClear}
            hitSlop={10}
            style={{ minHeight: 36, justifyContent: 'center' }}
          >
            <Text variant="small" color="accent" weight={600}>
              {t('explore.discover.clear')}
            </Text>
          </Pressable>
        ) : loading ? (
          <ActivityIndicator size="small" color={accent} />
        ) : (
          <Text variant="small" color="dim">
            {t('explore.booksCount', { n: items.length })}
          </Text>
        )}
      </View>

      {loading && items.length === 0 ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {[0, 1, 2].map((skeleton) => (
            <View
              key={skeleton}
              style={{ width: 112, height: 168, borderRadius: 10, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border }}
            />
          ))}
        </View>
      ) : items.length > 0 ? (
        <RecommendationRail items={items} onSelect={onSelect} />
      ) : (
        <View style={{ padding: 16, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, gap: 10 }}>
          <Text variant="small" color="dim">
            {error ?? t('explore.empty')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label={t('updates.retry')} size="sm" onPress={onRetry} />
            {canClear ? <Button label={t('explore.discover.clear')} variant="ghost" size="sm" onPress={onClear} /> : null}
          </View>
        </View>
      )}
    </View>
  );
}

/** Prateleira de recomendações com título e contagem ("Porque você leu…", "Mais de…", "Continue a série…"). */
export function TitledRail({ title, items, onSelect }: { title: string; items: RecommendedBook[]; onSelect: (rec: RecommendedBook) => void }) {
  const t = useT();
  return (
    <View style={{ marginTop: 22 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8 }}>
        <Text variant="title" style={{ flex: 1 }} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="small" color="dim">
          {t('explore.booksCount', { n: items.length })}
        </Text>
      </View>
      <RecommendationRail items={items} onSelect={onSelect} />
    </View>
  );
}

/** Livros da estante que batem com o filtro, a busca, a prateleira ou a série escolhida. */
export function LocalResults({ title, books, inSeries }: { title: string; books: Book[]; inSeries: boolean }) {
  const t = useT();
  const nav = useNav();
  return (
    <View style={{ marginTop: 24 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
        <Text variant="title" style={{ flex: 1, marginRight: 12 }}>
          {title}
        </Text>
        <Text variant="small" color="dim">
          {t('explore.booksCount', { n: books.length })}
        </Text>
      </View>

      {books.length === 0 ? (
        <Text variant="small" color="dim">
          {t('explore.emptyShelf')}
        </Text>
      ) : (
        <FlatList
          horizontal
          data={books}
          keyExtractor={(b) => b.id}
          showsHorizontalScrollIndicator={false}
          initialNumToRender={5}
          windowSize={5}
          contentContainerStyle={{ gap: 14, paddingBottom: 8, paddingHorizontal: 22 }}
          style={{ marginHorizontal: -22 }}
          renderItem={({ item: b }) => (
            <PressableScale
              pressedScale={0.98}
              accessibilityLabel={t('explore.bookA11y', { title: b.title, author: b.author })}
              onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
              style={{ width: 104 }}
            >
              <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={104} />
              <Text variant="body" weight={700} size={13} style={{ marginTop: 8 }} numberOfLines={1}>
                {b.title}
              </Text>
              <Text variant="small" color="dim" numberOfLines={1}>
                {inSeries && volumeOf(b) !== undefined ? t('explore.volume', { n: volumeOf(b)! }) : `${b.author} · ★ ${b.rating.toFixed(1)}`}
              </Text>
            </PressableScale>
          )}
        />
      )}
    </View>
  );
}

export interface Chip {
  key: string;
  label: string;
  selected: boolean;
  onPress: () => void;
}

/** Fileira rolável de pílulas selecionáveis (prateleiras inteligentes, séries). */
export function SelectableChips({ chips }: { chips: Chip[] }) {
  const { c, accent } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {chips.map((chip) => (
        <PressableScale
          key={chip.key}
          accessibilityRole="button"
          accessibilityState={{ selected: chip.selected }}
          onPress={chip.onPress}
          style={{
            minHeight: 44,
            maxWidth: 225,
            paddingHorizontal: 14,
            borderRadius: 22,
            justifyContent: 'center',
            backgroundColor: chip.selected ? accent : c.surface2,
          }}
        >
          <Text variant="small" weight={700} color={chip.selected ? c.onAccent : c.text} numberOfLines={1}>
            {chip.label}
          </Text>
        </PressableScale>
      ))}
    </ScrollView>
  );
}
