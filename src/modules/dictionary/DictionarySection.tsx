import { useState } from 'react';
import { Alert, Switch, View } from 'react-native';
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
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { DICT_COLLECTION, importDictionary, removeDictionary, type DictMeta } from './service';

/** Seção "Dicionário" dos Ajustes (slot `settings.sections`). */
export function DictionarySection() {
  const { c } = useTheme();
  const nav = useNav();
  const prefs = usePrefs((s) => s.prefs);
  const set = usePrefs((s) => s.set);
  const dicts = useDocs<DictMeta>(DICT_COLLECTION);
  const vocab = useDocs<VocabWord>(COLL.vocabulary);
  const [busy, setBusy] = useState(false);
  const edition = Math.max(0, WIKTIONARY_EDITIONS.findIndex((e) => e.id === prefs.dictionaryEdition));

  const add = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const m = await importDictionary();
      if (m) toast.show(`${m.name}: ${m.words.toLocaleString('pt-BR')} palavras`);
    } catch (e) {
      Alert.alert('Não deu para importar o dicionário', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Reveal i={6} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">Dicionário</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, gap: 14 }}>
        <Text variant="small" color="dim">Selecione uma palavra no leitor para ver a definição. Dicionários offline funcionam sem internet e nada sai do aparelho.</Text>

        <View style={{ gap: 8 }}>
          <Text variant="body" weight={700}>Dicionários offline</Text>
          {dicts.length === 0 ? <Text variant="small" color="dim">Nenhum importado. Aceita JSON ({'{"palavra": "definição"}'}) ou texto com palavra, TAB e definição.</Text> : null}
          {dicts.map((d) => (
            <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text variant="body" numberOfLines={1}>{d.name}</Text>
                <Text variant="caption" color="dim">{d.words.toLocaleString('pt-BR')} palavras</Text>
              </View>
              <IconButton icon="close" label={`Remover o dicionário ${d.name}`} tone="ghost" onPress={() => void removeDictionary(d)} />
            </View>
          ))}
          <Button label={busy ? 'Importando…' : 'Importar dicionário'} icon="plus" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => void add()} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text variant="body" weight={700}>Consultar no Wiktionary</Text>
            <Text variant="small" color="dim">A palavra selecionada é enviada ao wiktionary.org. Desligado, ele só é consultado quando você pedir.</Text>
          </View>
          <Switch value={prefs.dictionaryOnline} onValueChange={(v) => set({ dictionaryOnline: v })} accessibilityLabel="Consultar o Wiktionary automaticamente" />
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="small" color="dim">Idioma das definições</Text>
          <Segmented
            options={WIKTIONARY_EDITIONS.map((e) => e.id.toUpperCase())}
            index={edition}
            onChange={(i) => set({ dictionaryEdition: WIKTIONARY_EDITIONS[i].id })}
          />
        </View>

        <Button
          label={`Vocabulário · ${vocab.length} ${vocab.length === 1 ? 'palavra' : 'palavras'}`}
          icon="bookmark"
          size="sm"
          style={{ alignSelf: 'flex-start' }}
          onPress={() => nav.navigate('Vocabulary', {})}
        />
      </View>
    </Reveal>
  );
}
