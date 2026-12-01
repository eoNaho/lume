import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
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
  onOpenCollection: (collectionId?: string) => void;
  onSeeAll: () => void;
}

interface EditorialCuratedItem {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  meta?: string;
  variant: CuratedCardVariant;
  collectionId?: string;
}

const DEFAULT_EDITORIAL_CURATIONS: readonly EditorialCuratedItem[] = [
  {
    id: 'curated-recomecos',
    eyebrow: 'COLEÇÃO',
    title: 'Recomeços',
    description: 'Livros sobre mudanças, novos caminhos e segundas chances.',
    variant: 'light',
  },
  {
    id: 'curated-vozes-femininas',
    eyebrow: 'COLEÇÃO',
    title: 'Vozes Femininas',
    description: 'Narrativas íntimas, ensaios e clássicos essenciais.',
    variant: 'wine',
  },
  {
    id: 'curated-noites-silencio',
    eyebrow: 'COLEÇÃO',
    title: 'Leituras de Noite',
    description: 'Poesia, filosofia e capítulos curtos para desacelerar.',
    variant: 'navy',
  },
];

const CARD_WIDTH = 258;
const CARD_GAP = 12;

/**
 * Seção "Coleções curadas" do Discover (Spec v1.0, Etapa 6 + referência página 2).
 * Exibe as coleções reais do usuário quando existem; caso contrário, apresenta sugestões editoriais
 * que levam à tela de Coleções para montar a biblioteca.
 */
export function CuratedCollectionSection({
  collections,
  onOpenCollection,
  onSeeAll,
}: CuratedCollectionSectionProps) {
  const { c, accent } = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);

  const byId = useMemo(() => new Map(collections.map((item) => [item.id, item])), [collections]);

  const items = useMemo<EditorialCuratedItem[]>(() => {
    if (!collections.length) return [...DEFAULT_EDITORIAL_CURATIONS];
    const variants: CuratedCardVariant[] = ['light', 'wine', 'navy', 'dark'];
    return collections.map((col, idx) => {
      const folder = collectionPath(byId, col.id).at(-2)?.name;
      const count = col.bookIds.length;
      const unit = count === 1 ? 'livro' : 'livros';
      return {
        id: col.id,
        eyebrow: folder ? folder.toUpperCase() : 'COLEÇÃO',
        title: col.name,
        description:
          count > 0
            ? `Seleção da sua estante com ${count} ${unit} reunidos.`
            : 'Coleção pronta para receber seus livros favoritos.',
        meta: `${count} ${unit}`,
        variant: variants[idx % variants.length],
        collectionId: col.id,
      };
    });
  }, [collections, byId]);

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
            onPress={() => onOpenCollection(item.collectionId)}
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
