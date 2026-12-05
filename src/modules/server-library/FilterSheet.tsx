import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useT } from '@/core/i18n';
import type { ProviderInfo, ProviderSearchFilters } from '@/data/server/library';
import type { BookFormat } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import type { ProviderLanguageFilter } from './ProviderFilterPanel';
import { ALL_PROVIDERS } from './useProviderSearch';
import { YearRangeSlider } from './YearRangeSlider';

const PRIMARY_LANGS: readonly [string, ProviderLanguageFilter][] = [
  ['serverLibrary.lang.pt', 'pt'],
  ['serverLibrary.lang.en', 'en'],
  ['serverLibrary.lang.es', 'es'],
];

const EXTRA_LANGS: readonly [string, ProviderLanguageFilter][] = [
  ['serverLibrary.lang.fr', 'fr'],
  ['serverLibrary.lang.de', 'de'],
  ['serverLibrary.lang.it', 'it'],
];

const FORMATS: readonly [string, BookFormat][] = [
  ['EPUB', 'epub'],
  ['PDF', 'pdf'],
  ['CBZ', 'cbz'],
];

export interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  providers: readonly ProviderInfo[];
  provider: string | null;
  onChooseProvider: (id: string) => void;
  languageFilter?: ProviderLanguageFilter;
  onLanguageChange: (value?: ProviderLanguageFilter) => void;
  formatFilter?: BookFormat;
  onFormatChange: (value?: BookFormat) => void;
  searchFilters: ProviderSearchFilters;
  onYearChange: (from: number | undefined, to: number | undefined) => void;
  onClearAll: () => void;
  resultCount: number;
  hasQuery: boolean;
}

/** Folha modal de Filtros da tela Baixar livros: Fonte, Idioma (+3), Formato e Ano (slider duplo). */
export function FilterSheet({
  open,
  onClose,
  providers,
  provider,
  onChooseProvider,
  languageFilter,
  onLanguageChange,
  formatFilter,
  onFormatChange,
  searchFilters,
  onYearChange,
  onClearAll,
  resultCount,
  hasQuery,
}: FilterSheetProps) {
  const t = useT();
  const { c, accent } = useTheme();
  const isExtraLang = EXTRA_LANGS.some(([, code]) => code === languageFilter);
  const [showMoreLangs, setShowMoreLangs] = useState(isExtraLang);
  const moreLangsVisible = showMoreLangs || isExtraLang;

  const chip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <PressableScale
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        paddingHorizontal: 16,
        minHeight: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: selected ? accent : c.surface2,
      }}
    >
      <Text variant="small" weight={700} color={selected ? c.onAccent : c.text}>
        {label}
      </Text>
    </PressableScale>
  );

  const ctaLabel =
    hasQuery && resultCount > 0
      ? t('serverLibrary.filters.seeResults', { n: resultCount })
      : t('serverLibrary.filters.apply');

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('serverLibrary.filters.title')}
      headerRight={
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('serverLibrary.filters.clear')}
          onPress={onClearAll}
          style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'center' }}
        >
          <Text variant="body" color="dim" weight={600}>
            {t('serverLibrary.filters.clear')}
          </Text>
        </PressableScale>
      }
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 18, paddingBottom: 8 }}>
        {/* Fonte */}
        <View style={{ gap: 10 }}>
          <Text variant="small" color="dim" weight={600}>
            {t('serverLibrary.filters.source')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {providers.map((p) =>
              chip(p.id, p.name, provider === p.id, () => onChooseProvider(p.id)),
            )}
            {chip(ALL_PROVIDERS, t('serverLibrary.sources.allShort'), provider === ALL_PROVIDERS, () =>
              onChooseProvider(ALL_PROVIDERS),
            )}
          </View>
        </View>

        {/* Idioma */}
        <View style={{ gap: 10 }}>
          <Text variant="small" color="dim" weight={600}>
            {t('serverLibrary.filters.language')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PRIMARY_LANGS.map(([key, code]) =>
              chip(
                code,
                t(key as 'serverLibrary.lang.pt'),
                languageFilter === code,
                () => onLanguageChange(languageFilter === code ? undefined : code),
              ),
            )}
            {moreLangsVisible
              ? EXTRA_LANGS.map(([key, code]) =>
                  chip(
                    code,
                    t(key as 'serverLibrary.lang.fr'),
                    languageFilter === code,
                    () => onLanguageChange(languageFilter === code ? undefined : code),
                  ),
                )
              : chip('more-langs', '+3', false, () => setShowMoreLangs(true))}
          </View>
        </View>

        {/* Formato */}
        {provider !== 'openlibrary' ? (
          <View style={{ gap: 10 }}>
            <Text variant="small" color="dim" weight={600}>
              {t('serverLibrary.filters.format')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {FORMATS.map(([label, value]) =>
                chip(
                  value,
                  label,
                  formatFilter === value,
                  () => onFormatChange(formatFilter === value ? undefined : value),
                ),
              )}
            </View>
          </View>
        ) : null}

        {/* Ano */}
        <YearRangeSlider
          fromYear={searchFilters.fromYear}
          toYear={searchFilters.toYear}
          onChange={onYearChange}
        />

        {/* Botão primário */}
        <Button label={ctaLabel} variant="accent" size="lg" onPress={onClose} />
      </ScrollView>
    </Sheet>
  );
}
