import { useScreenEdge } from '@/ui/useScreenEdge';
import { FlatList } from 'react-native';
import type { RecommendedBook } from '@/data/discover/types';
import { haptic } from '@/ui/haptics';
import { RecommendationCard } from './RecommendationCard';

export function RecommendationRail({ items, onSelect }: { items: RecommendedBook[]; onSelect: (item: RecommendedBook) => void }) {
  const edge = useScreenEdge();
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={(item) => item.id}
      showsHorizontalScrollIndicator={false}
      initialNumToRender={5}
      windowSize={5}
      contentContainerStyle={{ gap: 14, paddingBottom: 8, paddingLeft: edge.left, paddingRight: edge.right }}
      style={{ marginLeft: -edge.left, marginRight: -edge.right }}
      renderItem={({ item, index }) => (
        <RecommendationCard item={item} index={index} onPress={() => { haptic.tap(); onSelect(item); }} />
      )}
    />
  );
}
