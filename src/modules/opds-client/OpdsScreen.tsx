import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { fetchOpds, importOpdsEntry, loadOpdsCatalogs, useOpdsCatalogs } from '@/data/opds/client';
import type { OpdsEntry } from '@/data/opds/parse';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

declare module '@/core/routes' {
  interface RouteMap {
    OpdsCatalog: Record<string, never>;
  }
}

export function OpdsScreen() {
  const t = useT();
  const nav = useNav();
  const { c, accent } = useTheme();
  const catalogs = useOpdsCatalogs((s) => s.catalogs);
  const loaded = useOpdsCatalogs((s) => s.loaded);
  const [catalogId, setCatalogId] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<OpdsEntry[]>([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const catalog = catalogs.find((c) => c.id === catalogId) ?? catalogs[0];

  useEffect(() => {
    if (!loaded) void loadOpdsCatalogs();
  }, [loaded]);
  useEffect(() => {
    if (catalog && !url) setUrl(catalog.url);
  }, [catalog, url]);

  const load = useCallback(async (target: string) => {
    setLoading(true);
    setError(null);
    try {
      const feed = await fetchOpds(target);
      setTitle(feed.title);
      setEntries(feed.entries);
      setUrl(target);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (catalog) void load(catalog.url);
  }, [catalog, load]);

  const field = { height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: c.surface2, color: c.text, fontSize: 14 } as const;

  return (
    <Screen glow="right" contentStyle={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="display" size={32} style={{ flex: 1 }}>{t('opds.title')}</Text>
      </View>
      {catalogs.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {catalogs.map((cat) => (
            <Button key={cat.id} size="sm" variant={cat.id === catalog?.id ? 'accent' : 'ghost'} label={cat.name || cat.url.replace(/^https?:\/\//, '')} onPress={() => { setCatalogId(cat.id); setUrl(cat.url); }} />
          ))}
        </View>
      ) : null}
      <TextInput value={query} onChangeText={setQuery} placeholder={t('opds.search')} placeholderTextColor={c.faint} accessibilityLabel={t('opds.search')} style={field} onSubmitEditing={() => catalog && void load(catalog.url.includes('{searchTerms}') ? catalog.url : catalog.url)} />
      {loading ? <ActivityIndicator color={accent} /> : null}
      {error ? <Text variant="small" color="accent">{error}</Text> : null}
      {title ? <Text variant="title">{title}</Text> : null}
      {entries.map((e) => (
        <View key={`${e.title}-${e.nav ?? e.files[0]?.url}`} style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 14, gap: 8 }}>
          <Text variant="body" weight={700} numberOfLines={2}>{e.title}</Text>
          {e.author ? <Text variant="small" color="dim" numberOfLines={1}>{e.author}</Text> : null}
          {e.nav ? (
            <Button size="sm" label={t('opds.openSection')} onPress={() => void load(e.nav!)} />
          ) : (
            <Button
              size="sm"
              variant="accent"
              label={t('opds.download')}
              onPress={() => {
                void importOpdsEntry(e)
                  .then((r) => toast.show(t('opds.imported', { n: r.added.length })))
                  .catch((err) => toast.show(err instanceof Error ? err.message : String(err)));
              }}
            />
          )}
        </View>
      ))}
    </Screen>
  );
}
