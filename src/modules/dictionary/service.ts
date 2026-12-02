import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { uid } from '@/core/date';
import { tNow } from '@/core/i18n';
import { docStore, type Doc } from '@/data/docStore';
import { findOffline, parseDictionary, type OfflineDict } from '@/data/dictionary/offline';
import type { DefSection, LookupResult } from '@/data/dictionary/types';
import { cleanLookup, lookupKeys } from '@/data/dictionary/words';
import { DICIONARIO_ABERTO_NAME, dicionarioAbertoUrl, parseDicionarioAberto } from '@/data/dictionary/dicionarioAberto';
import { MAX_DICTIONARY_BYTES, parseDictionaryUrl } from '@/data/dictionary/sources';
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

/** Confere o conteúdo (lança erro em português se não for um dicionário) e guarda no aparelho. */
async function saveDictionary(text: string, filename: string): Promise<DictMeta> {
  const dict = parseDictionary(text, filename);
  const ext = /\.json$/i.test(filename) ? 'json' : 'tsv';
  const meta: DictMeta = { id: uid('dic_'), name: filename.replace(/\.[^.]+$/, '') || tNow('dictionary.section'), words: dict.size, ext, addedAt: Date.now() };
  const file = fileOf(meta);
  file.create({ overwrite: true });
  file.write(text);
  cache.set(meta.id, dict);
  await docStore.put(DICT_COLLECTION, meta);
  return meta;
}

/**
 * Baixa um dicionário de um link https (um arquivo do GitHub, por exemplo) e o guarda.
 * Recusa arquivos acima do limite sem lê-los inteiros quando o servidor informa o tamanho.
 */
export async function importDictionaryFromUrl(input: string): Promise<DictMeta> {
  const { url, filename } = parseDictionaryUrl(input);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 90_000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(res.status === 404 ? tNow('dictionary.error.link404') : tNow('dictionary.error.http', { status: res.status }));
    const size = Number(res.headers.get('content-length'));
    if (size > MAX_DICTIONARY_BYTES) throw new Error(tNow('dictionary.error.size', { mb: Math.round(size / 1048576), max: MAX_DICTIONARY_BYTES / 1048576 }));
    const text = await res.text();
    if (text.length > MAX_DICTIONARY_BYTES) throw new Error(tNow('dictionary.error.tooBig'));
    return await saveDictionary(text, filename);
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error(tNow('dictionary.error.timeout'));
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Escolhe um arquivo, confere que dá para ler e o guarda. Devolve `null` se a pessoa cancelou. */
export async function importDictionary(): Promise<DictMeta | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const src = new File(asset.uri);
  try {
    return await saveDictionary(await src.text(), asset.name);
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

async function fetchJson(url: string, who: string, ms = 8000): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(tNow('dictionary.error.source', { who, status: res.status }));
    return await res.json();
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error(tNow('dictionary.error.sourceTimeout', { who }));
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Dicionário Aberto: a API não deriva plural nem flexão, então tenta também a forma base. */
async function lookupDicionarioAberto(word: string): Promise<LookupResult | null> {
  for (const key of lookupKeys(word).slice(0, 3)) {
    const sections = parseDicionarioAberto(await fetchJson(dicionarioAbertoUrl(key), tNow('dictionary.who.dicionarioAberto')));
    if (sections) return { word: key, source: 'dicionario-aberto', from: DICIONARIO_ABERTO_NAME, sections };
  }
  return null;
}

async function lookupOnline(word: string, edition: string): Promise<LookupResult | null> {
  // em português, o Dicionário Aberto (monolíngue) vem antes do Wiktionary
  if (edition === 'pt') {
    try {
      const hit = await lookupDicionarioAberto(word);
      if (hit) return hit;
    } catch {
      /* fora do ar: o Wiktionary ainda pode responder */
    }
  }
  // a edição escolhida primeiro; o inglês cobre bem palavras que a outra edição não tem
  for (const ed of edition === 'en' ? ['en'] : [edition, 'en']) {
    const sections: DefSection[] | null = parseWiktionary(await fetchJson(wiktionaryUrl(word, ed), tNow('dictionary.who.wiktionary')));
    if (sections) return { word, source: 'wiktionary', from: `Wiktionary (${ed})`, sections };
  }
  return null;
}

/** Procura nos dicionários offline (na ordem em que foram importados) e, se permitido, no Wiktionary. */
export async function lookupWord(raw: string, opts: { online: boolean; edition: string }): Promise<Outcome> {
  const word = cleanLookup(raw);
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
    return { kind: 'error', message: e instanceof Error ? e.message : tNow('dictionary.error.lookup') };
  }
}

/** A definição em uma linha, para guardar no vocabulário. */
export function summarize(result: LookupResult): string {
  return result.sections
    .flatMap((s) => s.lines)
    .slice(0, 3)
    .join(' · ');
}
