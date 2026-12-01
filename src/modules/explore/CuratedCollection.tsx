import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useT } from '@/core/i18n';
import { CURATED_TOPICS } from '@/data/discover/catalog';
import type { CuratedTopic } from '@/data/discover/types';
import { collectionPath } from '@/domain/collections';
import type { Collection } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/Text';
import {
  CuratedCollectionCard,
  type CuratedCardVariant,
} from '@/visual-engine/renderers/CuratedCollectionCard';

export interface CuratedCollectionSectionProps {
  collections: readonly Collection[];
  selectedCuratedId?: string | null;
  onSelectCuratedTopic: (topic: CuratedTopic) => void;
  onOpenUserCollection: (collectionId: string) => void;
  onSeeAll: () => void;
}

interface CardItem {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  meta?: string;
  variant: CuratedCardVariant;
  topic?: CuratedTopic;
  userCollectionId?: string;
}

const CARD_WIDTH = 258;
const CARD_GAP = 12;

/**
 * Seção "Coleções curadas" do Descobrir:
 * sempre oferece as curadorias editoriais reais (que recomendam novos livros do tema),
 * seguidas das coleções pessoais do usuário quando existirem.
 */
export function CuratedCollectionSection({
  collections,
  selectedCuratedId,
  onSelectCuratedTopic,
  onOpenUserCollection,
  onSeeAll,
}: CuratedCollectionSectionProps) {
  const { c, accent } = useTheme();
  const t = useT();
  const [activeIndex, setActiveIndex] = useState(0);

  const byId = useMemo(() => new Map(collections.map((item) => [item.id, item])), [collections]);

  const items = useMemo<CardItem[]>(() => {
    const editorialCards: CardItem[] = CURATED_TOPICS.map((topic) => ({
      id: topic.id,
      eyebrow: selectedCuratedId === topic.id ? t('explore.discover.exploringNow') : topic.eyebrow,
      title: topic.title,
      description: topic.description,
      meta:
        selectedCuratedId === topic.id
          ? t('explore.discover.activeFilter')
          : t('explore.discover.newBooksLink'),
      variant: topic.variant,
      topic,
    }));

    const variants: CuratedCardVariant[] = ['navy', 'dark', 'wine', 'light'];
    const userCards: CardItem[] = collections.map((col, idx) => {
      const folder = collectionPath(byId, col.id).at(-2)?.name;
      const count = col.bookIds.length;
      return {
        id: col.id,
        eyebrow: folder ? folder.toUpperCase() : t('explore.discover.yourCollection'),
        title: col.name,
        description:
          count > 0
            ? t('explore.discover.userCollectionDesc', { n: count })
            : t('explore.discover.userCollectionEmpty'),
        meta: t('explore.booksCount', { n: count }),
        variant: variants[idx % variants.length],
        userCollectionId: col.id,
      };
    });

    return [...editorialCards, ...userCards];
  }, [collections, byId, selectedCuratedId, t]);

  return (
    <View style={{ marginTop: 22 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          marginBottom: 10,
        }}
      >
        <Text variant="title" style={{ letterSpacing: -0.3 }}>
          {t('explore.discover.curatedTitle')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('explore.discover.seeAllCollectionsA11y')}
          onPress={onSeeAll}
          hitSlop={10}
          style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}
        >
          <Text variant="small" color="dim" weight={500}>
            {t('explore.discover.seeAllCollections')}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={CARD_WIDTH + CARD_GAP}
        snapToAlignment="start"
        contentContainerStyle={{ gap: CARD_GAP, paddingRight: 16 }}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / (CARD_WIDTH + CARD_GAP));
          setActiveIndex(Math.max(0, Math.min(items.length - 1, idx)));
        }}
      >
        {items.map((item) => (
          <CuratedCollectionCard
            key={item.id}
            id={item.id}
            eyebrow={item.eyebrow}
            title={item.title}
            description={item.description}
            meta={item.meta}
            variant={item.variant}
            width={CARD_WIDTH}
            height={148}
            onPress={() => {
              if (item.topic) onSelectCuratedTopic(item.topic);
              else if (item.userCollectionId) onOpenUserCollection(item.userCollectionId);
            }}
          />
        ))}
      </ScrollView>

      {items.length > 1 ? (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 6,
            marginTop: 12,
          }}
        >
          {items.slice(0, 6).map((item, idx) => (
            <View
              key={`${item.id}-dot`}
              style={{
                width: idx === activeIndex ? 14 : 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: idx === activeIndex ? accent : c.surface3,
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
