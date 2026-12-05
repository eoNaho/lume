import { View } from 'react-native';
import { useT } from '@/core/i18n';
import type { ProviderInfo, ProviderSearchFilters } from '@/data/server/library';
import type { BookFormat } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { FilterSheet } from './FilterSheet';
import { activeFilterChipTone } from './logic';
import { ALL_PROVIDERS } from './useProviderSearch';
import { YEAR_MAX, YEAR_MIN } from './YearRangeSlider';

export type ProviderLanguageFilter = 'pt' | 'en' | 'es' | 'fr' | 'de' | 'it';

const LANG_LABEL_KEY: Record<ProviderLanguageFilter, 'serverLibrary.lang.pt' | 'serverLibrary.lang.en' | 'serverLibrary.lang.es' | 'serverLibrary.lang.fr' | 'serverLibrary.lang.de' | 'serverLibrary.lang.it'> = {
  pt: 'serverLibrary.lang.pt',
  en: 'serverLibrary.lang.en',
  es: 'serverLibrary.lang.es',
  fr: 'serverLibrary.lang.fr',
  de: 'serverLibrary.lang.de',
  it: 'serverLibrary.lang.it',
};

export interface ProviderFilterPanelProps {
  providers: readonly ProviderInfo[];
  provider: string | null;
  canImport: boolean | null;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  filterCount: number;
  languageFilter?: ProviderLanguageFilter;
  onLanguageChange: (value?: ProviderLanguageFilter) => void;
  formatFilter?: BookFormat;
  onFormatChange: (value?: BookFormat) => void;
  fromYearInput: string;
  onFromYearChange: (value: string) => void;
  toYearInput: string;
  onToYearChange: (value: string) => void;
  searchFilters: ProviderSearchFilters;
  onClearFilters: () => void;
  onChooseProvider: (id: string) => void;
  resultCount: number;
  hasQuery: boolean;
}

/** Barra compacta da aba Fontes: pílula da fonte + botão Filtros · N + chips removíveis + modal Filtros. */
export function ProviderFilterPanel({
  providers,
  provider,
  canImport,
  filtersOpen,
  onToggleFilters,
  filterCount,
  languageFilter,
  onLanguageChange,
  formatFilter,
  onFormatChange,
  onFromYearChange,
  onToYearChange,
  searchFilters,
  onClearFilters,
  onChooseProvider,
  resultCount,
  hasQuery,
}: ProviderFilterPanelProps) {
  const t = useT();
  const { c, accent, isLight } = useTheme();
  const activeTone = activeFilterChipTone(c.bg, c.text, accent, isLight);

  const sourceLabel =
    provider === ALL_PROVIDERS || !provider
      ? t('serverLibrary.sources.allShort')
      : providers.find((p) => p.id === provider)?.name ?? t('serverLibrary.sources.allShort');

  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (languageFilter) {
    activeChips.push({
      key: `lang:${languageFilter}`,
      label: t(LANG_LABEL_KEY[languageFilter]),
      onRemove: () => onLanguageChange(undefined),
    });
  }
  if (formatFilter) {
    activeChips.push({
      key: `fmt:${formatFilter}`,
      label: formatFilter.toUpperCase(),
      onRemove: () => onFormatChange(undefined),
    });
  }
  if (searchFilters.fromYear || searchFilters.toYear) {
    const f = searchFilters.fromYear ?? YEAR_MIN;
    const u = searchFilters.toYear ?? YEAR_MAX;
    activeChips.push({
      key: `year:${f}-${u}`,
      label: `${f}–${u}`,
      onRemove: () => {
        onFromYearChange('');
        onToYearChange('');
      },
    });
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('serverLibrary.sources.label', { name: sourceLabel })}
          onPress={onToggleFilters}
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            borderRadius: 22,
            backgroundColor: c.surface2,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Icon name="globe" size={16} color={c.text} />
          <Text variant="small" weight={700} color={c.text}>
            {sourceLabel}
          </Text>
          <Icon name="chevronDown" size={15} color={c.dim} />
        </PressableScale>

        <PressableScale
          accessibilityRole="button"
          accessibilityState={{ expanded: filtersOpen }}
          accessibilityLabel={t('serverLibrary.filters.toggle', { n: filterCount })}
          onPress={onToggleFilters}
          style={{
            minHeight: 44,
            paddingHorizontal: 16,
            borderRadius: 22,
            backgroundColor: filterCount > 0 ? accent : c.surface2,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Icon name="sliders" size={15} color={filterCount > 0 ? c.onAccent : c.text} />
          <Text variant="small" weight={700} color={filterCount > 0 ? c.onAccent : c.text}>
            {t('serverLibrary.filters.toggle', { n: filterCount })}
          </Text>
        </PressableScale>
      </View>

      {activeChips.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {activeChips.map((chip) => (
            <PressableScale
              key={chip.key}
              accessibilityRole="button"
              accessibilityLabel={t('serverLibrary.filters.removeChip', { label: chip.label })}
              onPress={chip.onRemove}
              style={{
                minHeight: 38,
                paddingHorizontal: 14,
                borderRadius: 19,
                backgroundColor: activeTone.bg,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Text variant="small" weight={600} color={activeTone.fg}>
                {chip.label}
              </Text>
              <Icon name="close" size={13} color={activeTone.fg} stroke={2.2} />
            </PressableScale>
          ))}
        </View>
      ) : null}

      {canImport === false ? (
        <Text variant="small" color="dim">{t('serverLibrary.sources.adminOnly')}</Text>
      ) : null}

      <FilterSheet
        open={filtersOpen}
        onClose={onToggleFilters}
        providers={providers}
        provider={provider}
        onChooseProvider={onChooseProvider}
        languageFilter={languageFilter}
        onLanguageChange={onLanguageChange}
        formatFilter={formatFilter}
        onFormatChange={onFormatChange}
        searchFilters={searchFilters}
        onYearChange={(from, to) => {
          onFromYearChange(from ? String(from) : '');
          onToYearChange(to ? String(to) : '');
        }}
        onClearAll={() => {
          onClearFilters();
          onChooseProvider(ALL_PROVIDERS);
        }}
        resultCount={resultCount}
        hasQuery={hasQuery}
      />
    </View>
  );
}
