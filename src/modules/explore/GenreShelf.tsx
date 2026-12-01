import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/Text';
import { buildEditorialGenreSpines } from '@/visual-engine/generators/seed';
import { Bookshelf } from '@/visual-engine/renderers/Bookshelf';
import type { SpineSpec } from '@/visual-engine/types';

export interface GenreShelfProps {
  selectedGenreId?: string | null;
  onSelectGenre: (genreId: string | undefined, label?: string) => void;
  onSeeAll?: () => void;
  /** Renderizador opcional de camada procedural de material/shader para cada lombada. */
  renderSpineMaterial?: (
    spec: SpineSpec,
    bounds: { x: number; y: number; width: number; height: number; r: number },
  ) => React.ReactNode;
}

/**
 * Seção "Explore por gênero" com as 7 lombadas editoriais táteis alinhadas pelo pé sobre prateleira física.
 */
export function GenreShelf({
  selectedGenreId,
  onSelectGenre,
  onSeeAll,
  renderSpineMaterial,
}: GenreShelfProps) {
  const { isLight } = useTheme();
  const t = useT();
  const spines = useMemo(() => buildEditorialGenreSpines(), []);

  const handleSelect = (spec: SpineSpec) => {
    const id = spec.genreId ?? spec.id;
    if (selectedGenreId === id) {
      onSelectGenre(undefined, undefined);
    } else {
      onSelectGenre(id, spec.title);
    }
  };

  return (
    <View style={{ marginTop: 18 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          marginBottom: 4,
        }}
      >
        <Text variant="title" style={{ letterSpacing: -0.3 }}>
          {t('explore.discover.byGenre')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            selectedGenreId
              ? t('explore.discover.clearGenreA11y')
              : t('explore.discover.seeAllGenresA11y')
          }
          onPress={() => {
            if (selectedGenreId) onSelectGenre(undefined, undefined);
            else onSeeAll?.();
          }}
          hitSlop={10}
          style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}
        >
          <Text variant="small" color="dim" weight={500}>
            {selectedGenreId ? t('explore.discover.showAll') : t('explore.discover.seeAll')}
          </Text>
        </Pressable>
      </View>

      <View style={{ marginHorizontal: -4 }}>
        <Bookshelf
          spines={spines}
          selectedId={selectedGenreId}
          onSelect={handleSelect}
          shelfTopColor={isLight ? '#C9BFA9' : '#3C393F'}
          shelfFaceColor={isLight ? '#B1A690' : '#1B1A1E'}
          renderSpineMaterial={renderSpineMaterial}
          gap={2}
          horizontalPadding={8}
          accessibilityLabel={t('explore.discover.byGenre')}
        />
      </View>
    </View>
  );
}
