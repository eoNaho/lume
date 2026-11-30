/** Trecho selecionado no leitor (EPUB, TXT ou PDF). */

export const SELECT_MAX = 2000;
export const HIGHLIGHT_MIN = 8;

/** Palavra ou expressão curta para o dicionário. */
export function isLookupWord(text: string): boolean {
  const term = text.trim().replace(/\s+/gu, ' ');
  return term.length <= 80 && /\p{L}/u.test(term);
}

export function canHighlight(text: string): boolean {
  const n = text.trim().length;
  return n >= HIGHLIGHT_MIN && n <= SELECT_MAX;
}

/** Abre o Tradutor do Google com o trecho, no idioma de destino (edição do dicionário). */
export function translateUrl(text: string, to: 'pt' | 'en' | 'es' | 'fr' = 'pt'): string {
  const q = text.trim().slice(0, 1800);
  return `https://translate.google.com/?sl=auto&tl=${to}&text=${encodeURIComponent(q)}`;
}

/**
 * Acha `quote` (espaços já normalizados na seleção) dentro do texto do capítulo,
 * mesmo quando o HTML tem quebras de linha no meio. Devolve índices no texto original.
 */
export function locateQuote(haystack: string, quote: string): { start: number; end: number } | null {
  const q = quote.trim().replace(/\s+/g, ' ');
  if (!q) return null;
  const orig: number[] = [];
  let collapsed = '';
  let space = true;
  for (let i = 0; i < haystack.length; i++) {
    if (/\s/.test(haystack[i])) {
      if (!space && collapsed.length) {
        collapsed += ' ';
        orig.push(i);
      }
      space = true;
    } else {
      collapsed += haystack[i];
      orig.push(i);
      space = false;
    }
  }
  const at = collapsed.indexOf(q);
  if (at < 0) return null;
  return { start: orig[at], end: orig[at + q.length - 1] + 1 };
}
