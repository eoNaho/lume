import { fold, lookupKeys } from './words';

/**
 * Dicionário offline: um arquivo que a pessoa importa. Dois formatos:
 *  - JSON: `{ "casa": "definição" }`, `{ "casa": ["def 1", "def 2"] }` ou uma lista
 *    `[{ "word": "casa", "definition": "..." }]` (também `definitions`, `meaning`, `palavra`, `definicao`).
 *  - Texto: uma entrada por linha, `palavra<TAB>definição` (linhas repetidas somam definições).
 */

export interface OfflineDict {
  /** Chave exata em minúscula → palavra como escrita e definições. */
  exact: Map<string, { word: string; defs: string[] }>;
  /** Sem acento, para quando a pessoa seleciona "acao" e o dicionário tem "ação". */
  folded: Map<string, string>;
  size: number;
}

const asDefs = (v: unknown): string[] => {
  if (typeof v === 'string') return v.trim() ? [v.trim()] : [];
  if (Array.isArray(v)) return v.flatMap(asDefs);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return asDefs(o.definitions ?? o.definition ?? o.meaning ?? o.def ?? o.definicao ?? o.definição);
  }
  return [];
};

const wordOf = (o: Record<string, unknown>) => {
  const w = o.word ?? o.palavra ?? o.term ?? o.termo;
  return typeof w === 'string' ? w.trim() : '';
};

function entriesOf(text: string, filename: string): [string, string[]][] {
  const t = text.replace(/^﻿/, '').trim();
  if (/\.json$/i.test(filename) || t.startsWith('{') || t.startsWith('[')) {
    let raw: unknown;
    try {
      raw = JSON.parse(t);
    } catch {
      throw new Error('O arquivo não é um JSON válido.');
    }
    if (Array.isArray(raw)) {
      return raw.flatMap((o): [string, string[]][] => {
        if (!o || typeof o !== 'object') return [];
        const w = wordOf(o as Record<string, unknown>);
        return w ? [[w, asDefs(o)]] : [];
      });
    }
    if (raw && typeof raw === 'object') return Object.entries(raw as Record<string, unknown>).map(([w, v]) => [w.trim(), asDefs(v)]);
    throw new Error('O JSON precisa ser um objeto { palavra: definição } ou uma lista de entradas.');
  }
  const out: [string, string[]][] = [];
  for (const line of t.split(/\r?\n/)) {
    const i = line.indexOf('\t');
    if (i <= 0) continue;
    out.push([line.slice(0, i).trim(), asDefs(line.slice(i + 1))]);
  }
  return out;
}

/** Lê o arquivo inteiro. Lança um erro em português se não achar nenhuma entrada. */
export function parseDictionary(text: string, filename = ''): OfflineDict {
  const exact: OfflineDict['exact'] = new Map();
  for (const [word, defs] of entriesOf(text, filename)) {
    if (!word || !defs.length) continue;
    const key = word.toLowerCase();
    const cur = exact.get(key);
    if (cur) cur.defs.push(...defs);
    else exact.set(key, { word, defs: [...defs] });
  }
  if (!exact.size) {
    throw new Error('Não achei nenhuma entrada. Use JSON ({"palavra": "definição"}) ou linhas "palavra, TAB, definição".');
  }
  const folded = new Map<string, string>();
  for (const key of exact.keys()) {
    const f = fold(key);
    if (!folded.has(f)) folded.set(f, key);
  }
  return { exact, folded, size: exact.size };
}

export interface OfflineHit {
  word: string;
  defs: string[];
}

export function findOffline(dict: OfflineDict, word: string): OfflineHit | null {
  const keys = lookupKeys(word);
  for (const k of keys) {
    const hit = dict.exact.get(k);
    if (hit) return hit;
  }
  for (const k of keys) {
    const key = dict.folded.get(fold(k));
    const hit = key ? dict.exact.get(key) : undefined;
    if (hit) return hit;
  }
  return null;
}
