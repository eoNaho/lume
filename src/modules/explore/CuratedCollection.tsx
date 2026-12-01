import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { CURATED_TOPICS } from '@/data/discover/catalog';
import type { CuratedTopic } from '@/data/discover/types';
import { collectionPath } from '@/domain/collections';
import type { Collection } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/Text';
import { FONT_FAMILY } from '@/visual-engine/fonts';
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
  const [activeIndex, setActiveIndex] = useState(0);

  const byId = useMemo(() => new Map(collections.map((item) => [item.id, item])), [collections]);

  const items = useMemo<CardItem[]>(() => {
    const editorialCards: CardItem[] = CURATED_TOPICS.map((topic) => ({
      id: topic.id,
      eyebrow: selectedCuratedId === topic.id ? 'EXPLORANDO AGORA' : topic.eyebrow,
      title: topic.title,
      description: topic.description,
      meta: selectedCuratedId === topic.id ? 'Filtro ativo' : 'Novos livros →',
      variant: topic.variant,
      topic,
    }));

    const variants: CuratedCardVariant[] = ['navy', 'dark', 'wine', 'light'];
    const userCards: CardItem[] = collections.map((col, idx) => {
      const folder = collectionPath(byId, col.id).at(-2)?.name;
      const count = col.bookIds.length;
      const unit = count === 1 ? 'livro' : 'livros';
      return {
        id: col.id,
        eyebrow: folder ? folder.toUpperCase() : 'SUA COLEÇÃO',
        title: col.name,
        description:
          count > 0
            ? `Seleção da sua estante com ${count} ${unit} reunidos.`
            : 'Coleção pronta para receber seus livros favoritos.',
        meta: `${count} ${unit}`,
        variant: variants[idx % variants.length],
        userCollectionId: col.id,
      };
    });

    return [...editorialCards, ...userCards];
  }, [collections, byId, selectedCuratedId]);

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
        <Text
          style={{
            fontFamily: FONT_FAMILY.serifMedium,
            fontSize: 21,
            lineHeight: 26,
            color: c.text,
            letterSpacing: -0.2,
          }}
        >
          Coleções curadas
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver todas as coleções"
          onPress={onSeeAll}
          hitSlop={10}
          style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}
        >
          <Text variant="small" color="dim" weight={500}>
            Ver todas →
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
