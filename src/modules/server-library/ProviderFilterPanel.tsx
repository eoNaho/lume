import { ScrollView, TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import type { ProviderInfo, ProviderSearchFilters } from '@/data/server/library';
import type { BookFormat } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { ALL_PROVIDERS } from './useProviderSearch';

export type ProviderLanguageFilter = 'pt' | 'en' | 'es' | 'fr' | 'de' | 'it';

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
}

/** Seletor de fontes (Gutenberg, Open Library, Z-Library, OPDS) e painel de filtros da aba Fontes. */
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
  fromYearInput,
  onFromYearChange,
  toYearInput,
  onToYearChange,
  searchFilters,
  onClearFilters,
  onChooseProvider,
}: ProviderFilterPanelProps) {
  const t = useT();
  const { c, accent } = useTheme();

  const filterChip = (label: string, selected: boolean, onPress: () => void) => (
    <PressableScale
      key={label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        paddingHorizontal: 12,
        minHeight: 44,
        borderRadius: 22,
        justifyContent: 'center',
        backgroundColor: selected ? accent : c.surface2,
      }}
    >
      <Text variant="small" weight={700} color={selected ? c.onAccent : c.text}>
        {label}
      </Text>
    </PressableScale>
  );

  return (
    <View style={{ gap: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <PressableScale
          key={ALL_PROVIDERS}
          accessibilityState={{ selected: provider === ALL_PROVIDERS }}
          accessibilityLabel={t('serverLibrary.sources.allLabel')}
          onPress={() => onChooseProvider(ALL_PROVIDERS)}
          style={{
            paddingHorizontal: 16,
            height: 44,
            borderRadius: 22,
            justifyContent: 'center',
            backgroundColor: provider === ALL_PROVIDERS ? accent : c.surface2,
          }}
        >
          <Text variant="body" weight={700} size={13} color={provider === ALL_PROVIDERS ? c.onAccent : c.text}>
            {t('serverLibrary.sources.all')}
          </Text>
        </PressableScale>
        {providers.map((p) => {
          const on = p.id === provider;
          return (
            <PressableScale
              key={p.id}
              accessibilityState={{ selected: on }}
              accessibilityLabel={t('serverLibrary.sources.label', { name: p.name })}
              onPress={() => onChooseProvider(p.id)}
              style={{
                paddingHorizontal: 16,
                height: 44,
                borderRadius: 22,
                justifyContent: 'center',
                backgroundColor: on ? accent : c.surface2,
              }}
            >
              <Text variant="body" weight={700} size={13} color={on ? c.onAccent : c.text}>
                {p.name}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Button
          label={filtersOpen ? t('serverLibrary.filters.hide') : t('serverLibrary.filters.toggle', { n: filterCount })}
          size="md"
          onPress={onToggleFilters}
        />
        {filterCount ? (
          <Button label={t('serverLibrary.filters.clear')} variant="ghost" size="md" onPress={onClearFilters} />
        ) : null}
      </View>

      {filtersOpen ? (
        <View style={{ gap: 10, padding: 12, borderRadius: 16, backgroundColor: c.surface2 }}>
          <View style={{ gap: 6 }}>
            <Text variant="caption" color="dim">{t('serverLibrary.filters.language')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {([
                [t('serverLibrary.filters.all'), undefined],
                [t('serverLibrary.lang.pt'), 'pt'],
                ['English', 'en'],
                ['Español', 'es'],
                ['Français', 'fr'],
                ['Deutsch', 'de'],
                ['Italiano', 'it'],
              ] as const).map(([label, value]) =>
                filterChip(label, languageFilter === value, () => onLanguageChange(value)),
              )}
            </View>
          </View>

          {provider !== ALL_PROVIDERS && provider !== 'openlibrary' ? (
            <View style={{ gap: 6 }}>
              <Text variant="caption" color="dim">{t('serverLibrary.filters.format')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {([
                  [t('serverLibrary.filters.all'), undefined],
                  ['EPUB', 'epub'],
                  ['PDF', 'pdf'],
                  ['CBZ', 'cbz'],
                ] as const).map(([label, value]) =>
                  filterChip(label, formatFilter === value, () => onFormatChange(value)),
                )}
              </View>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text variant="caption" color="dim">{t('serverLibrary.filters.fromYear')}</Text>
              <TextInput
                accessibilityLabel={t('serverLibrary.filters.fromYear')}
                value={fromYearInput}
                onChangeText={(v) => onFromYearChange(v.replace(/\D/g, '').slice(0, 4))}
                placeholder="1900"
                placeholderTextColor={c.faint}
                keyboardType="number-pad"
                maxLength={4}
                style={{ height: 44, borderRadius: 12, paddingHorizontal: 12, color: c.text, backgroundColor: c.bg, fontSize: 16 }}
              />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text variant="caption" color="dim">{t('serverLibrary.filters.toYear')}</Text>
              <TextInput
                accessibilityLabel={t('serverLibrary.filters.toYear')}
                value={toYearInput}
                onChangeText={(v) => onToYearChange(v.replace(/\D/g, '').slice(0, 4))}
                placeholder="2025"
                placeholderTextColor={c.faint}
                keyboardType="number-pad"
                maxLength={4}
                style={{ height: 44, borderRadius: 12, paddingHorizontal: 12, color: c.text, backgroundColor: c.bg, fontSize: 16 }}
              />
            </View>
          </View>

          <Text variant="caption" color="faint">{t('serverLibrary.filters.missingHint')}</Text>
          {searchFilters.fromYear && searchFilters.toYear && searchFilters.fromYear > searchFilters.toYear ? (
            <Text variant="caption" color="accent">{t('serverLibrary.filters.yearOrder')}</Text>
          ) : null}
        </View>
      ) : null}

      {canImport === false ? (
        <Text variant="small" color="dim">{t('serverLibrary.sources.adminOnly')}</Text>
      ) : null}
      {provider ? (
        <Text variant="caption" color="faint">
          {provider === ALL_PROVIDERS
            ? t('serverLibrary.sources.allHint')
            : providers.find((p) => p.id === provider)?.description}
        </Text>
      ) : null}
    </View>
  );
}
