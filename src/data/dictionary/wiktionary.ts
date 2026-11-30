import type { DefSection } from './types';

/**
 * Wiktionary pela API do MediaWiki, que existe igual em todas as edições (pt, en, es, fr...).
 * Aqui só há código puro; a rede fica no módulo. Sem chave de API.
 */

export const WIKTIONARY_EDITIONS = [
  { id: 'pt', label: 'Português' },
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
  { id: 'fr', label: 'Français' },
] as const;
export type WiktionaryEdition = (typeof WIKTIONARY_EDITIONS)[number]['id'];

export function wiktionaryUrl(word: string, edition: string): string {
  const q = new URLSearchParams({
    action: 'query',
    prop: 'extracts',
    explaintext: '1',
    redirects: '1',
    format: 'json',
    formatversion: '2',
    origin: '*',
    titles: word,
  });
  return `https://${edition}.wiktionary.org/w/api.php?${q.toString()}`;
}

/** Seções que não são definição. O nome muda por edição, então é uma lista de padrões. */
const SKIP = /etimolog|etymolog|pronun|pronún|prononc|tradu|translat|ver também|see also|voir aussi|véase|referên|referenc|anagram|derivad|derivat|related|relacion|sinónim|sinonim|synonym|antónim|antonim|antonym|hiperónim|hipónim|expressões|expresiones|descend|conjugaç|conjugac|declin|declens|inflect|further reading|leitura|notas|notes|enlaces|liens/i;

const MAX_LINES = 8;
const MAX_LINE = 280;

/** Extrai a resposta de `prop=extracts`. Devolve `null` se a página não existe. */
export function parseWiktionary(json: unknown): DefSection[] | null {
  const page = (json as { query?: { pages?: { missing?: boolean; extract?: string }[] } } | null)?.query?.pages?.[0];
  if (!page || page.missing || typeof page.extract !== 'string' || !page.extract.trim()) return null;

  const sections: DefSection[] = [];
  let cur: DefSection = { lines: [] };
  let skipping = false;
  const push = () => {
    if (cur.lines.length) sections.push(cur);
  };
  for (const raw of page.extract.split(/\r?\n/)) {
    const h = /^(=+)\s*(.+?)\s*\1$/.exec(raw.trim());
    if (h) {
      push();
      // "== Português ==" é o idioma, não uma classe gramatical: abre bloco sem título próprio
      skipping = SKIP.test(h[2]);
      cur = { heading: h[1].length >= 3 ? h[2] : undefined, lines: [] };
      continue;
    }
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line || skipping) continue;
    cur.lines.push(line.length > MAX_LINE ? `${line.slice(0, MAX_LINE - 1).trimEnd()}…` : line);
  }
  push();

  return sections.length ? limitSections(sections) : null;
}

/** Limita o total de linhas para a folha não virar um verbete inteiro. */
export function limitSections(sections: DefSection[], max = MAX_LINES): DefSection[] {
  let left = max;
  const out: DefSection[] = [];
  for (const s of sections) {
    if (left <= 0) break;
    const lines = s.lines.slice(0, left);
    left -= lines.length;
    out.push({ heading: s.heading, lines });
  }
  return out;
}
