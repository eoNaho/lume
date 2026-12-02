import { useState } from 'react';
import { Alert, Switch, TextInput, View } from 'react-native';
import { formatNumber, useLocale, useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { WIKTIONARY_EDITIONS } from '@/data/dictionary/wiktionary';
import { COLL } from '@/domain/actions';
import type { VocabWord } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { DICT_COLLECTION, importDictionary, importDictionaryFromUrl, removeDictionary, type DictMeta } from './service';

/** Seção "Dicionário" dos Ajustes (slot `settings.sections`). */
export function DictionarySection() {
  const t = useT();
  const locale = useLocale();
  const { c } = useTheme();
  const nav = useNav();
  const prefs = usePrefs((s) => s.prefs);
  const set = usePrefs((s) => s.set);
  const dicts = useDocs<DictMeta>(DICT_COLLECTION);
  const vocab = useDocs<VocabWord>(COLL.vocabulary);
  const [busy, setBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const edition = Math.max(0, WIKTIONARY_EDITIONS.findIndex((e) => e.id === prefs.dictionaryEdition));

  const add = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const m = await importDictionary();
      if (m) toast.show(t('dictionary.toast.imported', { name: m.name, n: formatNumber(m.words, locale) }));
    } catch (e) {
      Alert.alert(t('dictionary.error.import'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const fromLink = async () => {
    if (busy || !link.trim()) return;
    setBusy(true);
    try {
      const m = await importDictionaryFromUrl(link);
      setLinkOpen(false);
      setLink('');
      toast.show(t('dictionary.toast.imported', { name: m.name, n: formatNumber(m.words, locale) }));
    } catch (e) {
      Alert.alert(t('dictionary.error.link'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Reveal i={6} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('dictionary.section')}</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, gap: 14 }}>
        <Text variant="small" color="dim">{t('dictionary.intro')}</Text>

        <View style={{ gap: 8 }}>
          <Text variant="body" weight={700}>{t('dictionary.offline')}</Text>
          {dicts.length === 0 ? <Text variant="small" color="dim">{t('dictionary.empty')}</Text> : null}
          {dicts.map((d) => (
            <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text variant="body" numberOfLines={1}>{d.name}</Text>
                <Text variant="caption" color="dim">{t('dictionary.words', { n: formatNumber(d.words, locale) })}</Text>
              </View>
              <IconButton icon="close" label={t('dictionary.a11y.remove', { name: d.name })} tone="ghost" onPress={() => void removeDictionary(d)} />
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label={busy ? t('dictionary.importing') : t('dictionary.importFile')} icon="plus" size="sm" onPress={() => void add()} />
            <Button label={t('dictionary.importLink')} icon="download" size="sm" onPress={() => setLinkOpen(true)} />
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text variant="body" weight={700}>{t('dictionary.online')}</Text>
            <Text variant="small" color="dim">{t('dictionary.onlineHint')}</Text>
          </View>
          <Switch value={prefs.dictionaryOnline} onValueChange={(v) => set({ dictionaryOnline: v })} accessibilityLabel={t('dictionary.a11y.online')} />
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="small" color="dim">{t('dictionary.edition')}</Text>
          <Segmented
            options={WIKTIONARY_EDITIONS.map((e) => e.id.toUpperCase())}
            index={edition}
            onChange={(i) => set({ dictionaryEdition: WIKTIONARY_EDITIONS[i].id })}
          />
        </View>

        <Button
          label={t('dictionary.vocabulary', { n: vocab.length })}
          icon="bookmark"
          size="sm"
          style={{ alignSelf: 'flex-start' }}
          onPress={() => nav.navigate('Vocabulary', {})}
        />
      </View>

      <Sheet open={linkOpen} onClose={() => setLinkOpen(false)} title={t('dictionary.sheet.title')}>
        <Text variant="small" color="dim">{t('dictionary.sheet.body')}</Text>
        <TextInput
          value={link}
          onChangeText={setLink}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder={t('dictionary.sheet.placeholder')}
          placeholderTextColor={c.faint}
          accessibilityLabel={t('dictionary.sheet.a11y')}
          onSubmitEditing={() => void fromLink()}
          style={{ height: 52, borderRadius: 26, paddingHorizontal: 18, backgroundColor: c.surface2, color: c.text, fontSize: 15 }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label={busy ? t('dictionary.downloading') : t('dictionary.import')} variant="accent" onPress={() => void fromLink()} />
          <Button label={t('common.cancel')} variant="ghost" onPress={() => setLinkOpen(false)} />
        </View>
      </Sheet>
    </Reveal>
  );
}
