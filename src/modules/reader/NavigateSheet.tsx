import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import type { ReaderTools } from '@/core/module';
import type { Bookmark } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Sumário e busca, quando o motor do formato oferece. */
  tools: ReaderTools | null;
  bookmarks: Bookmark[];
  currentPage: number;
  totalPages: number;
  onAddBookmark: () => void;
  onRemoveBookmark: (id: string) => void;
  onJumpPage: (page: number) => void;
  initialQuery?: string | null;
  onInitialQueryConsumed?: () => void;
}

type Hit = { target: number; snippet: string; where?: string };
const TABS = ['Sumário', 'Busca', 'Marcadores'];

/** Folha do leitor: pular de capítulo, procurar um trecho e voltar a páginas marcadas. */
export function NavigateSheet({ open, onClose, tools, bookmarks, currentPage, totalPages, onAddBookmark, onRemoveBookmark, onJumpPage, initialQuery, onInitialQueryConsumed }: Props) {
  const { c } = useTheme();
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);

  const runSearch = async (text = query) => {
    if (!tools?.search || searching) return;
    setSearching(true);
    try {
      setHits(await tools.search(text));
    } catch {
      setHits([]);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    const search = tools?.search;
    if (!open || !initialQuery || !search) return;
    setTab(1);
    setQuery(initialQuery);
    onInitialQueryConsumed?.();
    void (async () => {
      setSearching(true);
      try {
        setHits(await search(initialQuery));
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    })();
  }, [open, initialQuery, tools, onInitialQueryConsumed]);

  const row = { minHeight: 44, justifyContent: 'center' as const, paddingVertical: 8 };
  const empty = (msg: string) => <Text variant="small" color="dim">{msg}</Text>;

  return (
    <Sheet open={open} onClose={onClose} title="Navegar">
      <View style={{ alignItems: 'center' }}>
        <Segmented options={TABS} index={tab} onChange={setTab} width={320} />
      </View>

      {tab === 0 ? (
        tools && tools.toc.length > 0 ? (
          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 2 }}>
            {tools.toc.map((t, i) => (
              <PressableScale
                key={`${t.target}-${i}`}
                accessibilityLabel={t.label}
                pressedScale={0.98}
                onPress={() => {
                  onClose();
                  tools.goTo(t.target);
                }}
                style={{ ...row, paddingLeft: t.depth * 16 }}
              >
                <Text variant="body" weight={t.depth === 0 ? 700 : 500}>{t.label}</Text>
              </PressableScale>
            ))}
          </ScrollView>
        ) : (
          empty('Este livro não tem sumário.')
        )
      ) : null}

      {tab === 1 ? (
        tools?.search ? (
          <View style={{ gap: 10 }}>
            <TextInput
              value={query}
              onChangeText={(v) => {
                setQuery(v);
                setHits(null);
              }}
              placeholder="Procurar no livro"
              placeholderTextColor={c.faint}
              accessibilityLabel="Procurar no livro"
              returnKeyType="search"
              onSubmitEditing={() => void runSearch()}
              style={{ height: 48, borderRadius: 24, paddingHorizontal: 18, backgroundColor: c.surface2, color: c.text, fontWeight: '500', fontSize: 15 }}
            />
            <Button label={searching ? 'Procurando…' : 'Procurar'} variant="accent" size="sm" onPress={() => void runSearch()} />
            {hits && hits.length === 0 ? empty('Nada encontrado.') : null}
            {hits && hits.length > 0 ? (
              <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 2 }}>
                {hits.map((h, i) => (
                  <PressableScale
                    key={`${h.target}-${i}`}
                    accessibilityLabel={`${h.where ?? `Capítulo ${h.target + 1}`}: ${h.snippet}`}
                    pressedScale={0.98}
                    onPress={() => {
                      onClose();
                      tools.goTo(h.target, query.trim());
                    }}
                    style={row}
                  >
                    <Text variant="caption" color="faint">{h.where ?? `Capítulo ${h.target + 1}`}</Text>
                    <Text variant="small" numberOfLines={2}>{h.snippet}</Text>
                  </PressableScale>
                ))}
              </ScrollView>
            ) : null}
          </View>
        ) : (
          empty('A busca no texto ainda não está disponível para este formato.')
        )
      ) : null}

      {tab === 2 ? (
        <View style={{ gap: 10 }}>
          <Button label={`Marcar página ${currentPage}`} icon="bookmark" variant="accent" size="sm" onPress={onAddBookmark} />
          {bookmarks.length === 0 ? empty('Nenhuma página marcada.') : null}
          <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 2 }}>
            {[...bookmarks].sort((a, b) => a.page - b.page).map((m) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <PressableScale
                  accessibilityLabel={`Ir para a página ${m.page}`}
                  pressedScale={0.98}
                  onPress={() => {
                    onClose();
                    onJumpPage(m.page);
                  }}
                  style={{ ...row, flex: 1 }}
                >
                  <Text variant="body" weight={700}>Página {m.page}</Text>
                  <Text variant="caption" color="dim">
                    {totalPages > 0 ? `${Math.round((m.page / totalPages) * 100)}% do livro` : ''}
                  </Text>
                </PressableScale>
                <PressableScale
                  accessibilityLabel={`Remover marcador da página ${m.page}`}
                  onPress={() => onRemoveBookmark(m.id)}
                  style={{ minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text variant="small" color="dim">Remover</Text>
                </PressableScale>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </Sheet>
  );
}
