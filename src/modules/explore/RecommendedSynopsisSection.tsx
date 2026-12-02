import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/Text';

export interface RecommendedSynopsisSectionProps {
  author: string;
  genre: string;
  synopsis: string | null;
  displayedSynopsis: string | null;
  loadingSynopsis: boolean;
  showingTranslated: boolean;
  translating: boolean;
  translateError: string | null;
  onToggleTranslate: () => void;
}

/** Seção "Sobre a obra" com carregamento sob demanda e tradução em 1 toque. */
export function RecommendedSynopsisSection({
  author,
  genre,
  synopsis,
  displayedSynopsis,
  loadingSynopsis,
  showingTranslated,
  translating,
  translateError,
  onToggleTranslate,
}: RecommendedSynopsisSectionProps) {
  const t = useT();
  const { accent } = useTheme();

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text variant="small" weight={700}>
          {t('explore.rec.aboutWork')}
        </Text>
        {synopsis ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showingTranslated ? t('explore.rec.showOriginal') : t('explore.rec.translate')}
            onPress={onToggleTranslate}
            hitSlop={10}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
          >
            <Text variant="caption" color="accent" weight={700}>
              {translating
                ? t('explore.rec.translating')
                : showingTranslated
                  ? t('explore.rec.showOriginal')
                  : t('explore.rec.translate')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {loadingSynopsis && !displayedSynopsis ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
          <ActivityIndicator size="small" color={accent} />
          <Text variant="small" color="dim">
            {t('explore.rec.loadingSynopsis')}
          </Text>
        </View>
      ) : (
        <Text variant="small" color="dim" style={{ lineHeight: 20 }}>
          {displayedSynopsis || t('explore.rec.fallbackSynopsis', { author, genre })}
        </Text>
      )}
      {translateError ? (
        <Text variant="caption" color="accent">
          {translateError}
        </Text>
      ) : null}
    </View>
  );
}
