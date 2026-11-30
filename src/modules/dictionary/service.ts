import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { uid } from '@/core/date';
import { docStore, type Doc } from '@/data/docStore';
import { findOffline, parseDictionary, type OfflineDict } from '@/data/dictionary/offline';
import type { DefSection, LookupResult } from '@/data/dictionary/types';
import { cleanWord } from '@/data/dictionary/words';
import { parseWiktionary, wiktionaryUrl } from '@/data/dictionary/wiktionary';

/** Dicionários offline importados: só os metadados vão para o banco (e sincronizam); o arquivo fica em cada aparelho. */
export const DICT_COLLECTION = 'dictionaries';

export interface DictMeta extends Doc {
  name: string;
  words: number;
  /** Extensão do arquivo guardado (json, tsv, txt). */
  ext: string;
  addedAt: number;
}

const dir = () => {
  const d = new Directory(Paths.document, 'dictionaries');
  if (!d.exists) d.create({ intermediates: true });
  return d;
};
const fileOf = (m: DictMeta) => new File(dir(), `${m.id}.${m.ext}`);

/** Lidos uma vez e guardados: um dicionário grande não deve ser reprocessado a cada palavra. */
const cache = new Map<string, OfflineDict>();

export const listDictionaries = () => [...docStore.snapshot<DictMeta>(DICT_COLLECTION)].sort((a, b) => a.addedAt - b.addedAt);

async function load(m: DictMeta): Promise<OfflineDict | null> {
  const hit = cache.get(m.id);
  if (hit) return hit;
  const f = fileOf(m);
  // o arquivo é por aparelho: um dicionário que chegou pela sincronização pode não existir aqui
  if (!f.exists) return null;
  const dict = parseDictionary(await f.text(), `x.${m.ext}`);
  cache.set(m.id, dict);
  return dict;
}

/** Escolhe um arquivo, confere que dá para ler e o guarda. Devolve `null` se a pessoa cancelou. */
export async function importDictionary(): Promise<DictMeta | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const src = new File(asset.uri);
  try {
    const dict = parseDictionary(await src.text(), asset.name);
    const ext = /\.json$/i.test(asset.name) ? 'json' : 'tsv';
    const meta: DictMeta = { id: uid('dic_'), name: asset.name.replace(/\.[^.]+$/, '') || 'Dicionário', words: dict.size, ext, addedAt: Date.now() };
    await src.copy(fileOf(meta));
    cache.set(meta.id, dict);
    await docStore.put(DICT_COLLECTION, meta);
    return meta;
  } finally {
    try {
      src.delete();
    } catch {
      /* a cópia temporária já não existe */
    }
  }
}

export async function removeDictionary(m: DictMeta) {
  cache.delete(m.id);
  try {
    fileOf(m).delete();
  } catch {
    /* já não estava neste aparelho */
  }
  await docStore.remove(DICT_COLLECTION, m.id);
}

export type Outcome =
  | { kind: 'found'; result: LookupResult }
  | { kind: 'none' }
  | { kind: 'error'; message: string };

async function fetchJson(url: string, ms = 8000): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`O Wiktionary respondeu ${res.status}.`);
    return await res.json();
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error('O Wiktionary demorou demais para responder.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function lookupOnline(word: string, edition: string): Promise<LookupResult | null> {
  // a edição escolhida primeiro; o inglês cobre bem palavras que a outra edição não tem
  for (const ed of edition === 'en' ? ['en'] : [edition, 'en']) {
    const sections: DefSection[] | null = parseWiktionary(await fetchJson(wiktionaryUrl(word, ed)));
    if (sections) return { word, source: 'wiktionary', from: `Wiktionary (${ed})`, sections };
  }
  return null;
}

/** Procura nos dicionários offline (na ordem em que foram importados) e, se permitido, no Wiktionary. */
export async function lookupWord(raw: string, opts: { online: boolean; edition: string }): Promise<Outcome> {
  const word = cleanWord(raw);
  if (!word) return { kind: 'none' };
  for (const meta of listDictionaries()) {
    try {
      const dict = await load(meta);
      const hit = dict && findOffline(dict, word);
      if (hit) return { kind: 'found', result: { word: hit.word, source: 'offline', from: meta.name, sections: [{ lines: hit.defs }] } };
    } catch {
      /* um dicionário quebrado não impede os outros */
    }
  }
  if (!opts.online) return { kind: 'none' };
  try {
    const result = await lookupOnline(word, opts.edition);
    return result ? { kind: 'found', result } : { kind: 'none' };
  } catch (e) {
    return { kind: 'error', message: e instanceof Error ? e.message : 'Não consegui consultar o Wiktionary.' };
  }
}

/** A definição em uma linha, para guardar no vocabulário. */
export function summarize(result: LookupResult): string {
  return result.sections
    .flatMap((s) => s.lines)
    .slice(0, 3)
    .join(' · ');
}
