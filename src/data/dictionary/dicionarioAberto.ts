import { limitSections } from './wiktionary';
import type { DefSection } from './types';

/**
 * Dicionário Aberto (dicionario-aberto.net): dicionário monolíngue do português, com API pública sem chave.
 * `GET /word/<palavra>` devolve uma lista de verbetes com o XML (TEI) de cada um. Aqui só há código puro.
 */

export const DICIONARIO_ABERTO_NAME = 'Dicionário Aberto';

export const dicionarioAbertoUrl = (word: string) => `https://api.dicionario-aberto.net/word/${encodeURIComponent(word)}`;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const text = (xml: string) =>
  xml
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(cp) && cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });

/** O dicionário marca itálico com _sublinhado_: tiramos a marca e ficamos com o texto. */
const plain = (s: string) => text(s).replace(/_([^_]+)_/g, '$1').replace(/\s+/g, ' ').trim();

/** Abreviações de classe gramatical mais comuns, escritas por extenso. O resto aparece como veio. */
const CLASSES: Record<string, string> = {
  'm.': 'Substantivo masculino',
  'f.': 'Substantivo feminino',
  'm. e f.': 'Substantivo masculino e feminino',
  'adj.': 'Adjetivo',
  'adv.': 'Advérbio',
  'v. t.': 'Verbo transitivo',
  'v. i.': 'Verbo intransitivo',
  'v. t. d.': 'Verbo transitivo direto',
  'v. t. i.': 'Verbo transitivo indireto',
  'v. p.': 'Verbo pronominal',
  'prep.': 'Preposição',
  'conj.': 'Conjunção',
  'interj.': 'Interjeição',
  'pron.': 'Pronome',
  'num.': 'Numeral',
  'art.': 'Artigo',
};

/** Extrai as definições da resposta de `/word/<palavra>`. Devolve `null` se não houver verbete. */
export function parseDicionarioAberto(json: unknown): DefSection[] | null {
  if (!Array.isArray(json)) return null;
  const sections: DefSection[] = [];
  const seen = new Set<string>();
  for (const item of json) {
    const xml = (item as { xml?: unknown })?.xml;
    if (typeof xml !== 'string') continue;
    let lastClass: string | undefined;
    for (const m of xml.matchAll(/<sense\b[^>]*>([\s\S]*?)<\/sense>/g)) {
      const body = m[1];
      const gram = /<gramGrp>([\s\S]*?)<\/gramGrp>/.exec(body)?.[1];
      const cls = gram ? plain(gram) : '';
      // um sentido sem classe própria ("ast") continua o anterior
      const heading = cls ? (CLASSES[cls.toLowerCase()] ?? cls) : lastClass;
      if (cls) lastClass = heading;
      const def = /<def>([\s\S]*?)<\/def>/.exec(body)?.[1] ?? '';
      const lines = def
        .split(/\r?\n/)
        .map(plain)
        .filter((l) => l && !seen.has(l));
      lines.forEach((l) => seen.add(l));
      if (lines.length) sections.push({ heading, lines });
    }
  }
  return sections.length ? limitSections(sections) : null;
}
