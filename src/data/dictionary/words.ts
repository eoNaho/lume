/** Normalização de palavras para consulta. Puro: nada de rede nem de arquivo. */

const MAX = 40;

/** Tira pontuação e aspas das pontas ("«casa»," → "casa"). Devolve '' se não for uma palavra só. */
export function cleanWord(raw: string): string {
  const w = raw.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!w || w.length > MAX || /\s/u.test(w) || !/\p{L}/u.test(w)) return '';
  return w;
}

/** Normaliza uma palavra ou expressão curta para procurar no dicionário. */
export function cleanLookup(raw: string): string {
  const term = raw.trim().replace(/\s+/gu, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  return term.length <= 80 && /\p{L}/u.test(term) ? term : '';
}

/** "Ação" e "acao" devem achar a mesma entrada: minúscula e sem acento. */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

/**
 * Formas para tentar, da mais provável para a menos: a própria palavra e depois a base provável
 * (plural do português e do inglês, possessivo). Não é lematização de verdade; é o que cobre o dia a dia.
 */
export function lookupKeys(word: string): string[] {
  const w = word.toLowerCase();
  const out = [w];
  if (/\s/u.test(w)) return out;
  const add = (s: string) => {
    if (s.length >= 2 && !out.includes(s)) out.push(s);
  };
  add(w.replace(/['’]s$/u, ''));
  if (/(ões|ães)$/u.test(w)) add(w.slice(0, -3) + 'ão');
  if (/ais$/u.test(w)) add(w.slice(0, -3) + 'al');
  if (/eis$/u.test(w)) add(w.slice(0, -3) + 'el');
  if (/ies$/u.test(w)) add(w.slice(0, -3) + 'y');
  if (/(ses|xes|zes|ches|shes|res)$/u.test(w)) add(w.slice(0, -2));
  if (/s$/u.test(w) && !/ss$/u.test(w)) add(w.slice(0, -1));
  if (/ing$/u.test(w) && w.length > 5) {
    add(w.slice(0, -3));
    add(w.slice(0, -3) + 'e');
  }
  if (/ed$/u.test(w) && w.length > 4) {
    add(w.slice(0, -2));
    add(w.slice(0, -1));
  }
  return out;
}
