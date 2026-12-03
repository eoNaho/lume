/**
 * Destaques e notas do Kindle ("My Clippings.txt" / "Meus recortes.txt"). Puro: texto entra, plano sai.
 *
 * Cada recorte vem assim, separado por "==========":
 *   Título do Livro (Autor)
 *   - Seu destaque na página 12 | posição 180-182 | Adicionado: segunda-feira, 3 de abril de 2023 10:00:00
 *   <linha em branco>
 *   texto
 *
 * O texto da linha do meio muda com o idioma do Kindle; por isso o tipo e a página são reconhecidos por
 * palavras-chave em vários idiomas. Marcadores (sem texto) são ignorados.
 */

export interface Clipping {
  title: string;
  author: string;
  kind: 'highlight' | 'note';
  text: string;
  page?: number;
  /** Posição inicial e final no livro (o Kindle numera assim; serve para casar nota com destaque). */
  loc?: [number, number];
}

const SEPARATOR = /^={6,}\s*$/m;
const NOTE = /\b(note|nota|notiz|remarque|nota)\b/i;
const HIGHLIGHT = /\b(highlight|destaque|subrayado|resaltado|surlignement|markierung|evidenziazione)\b/i;
const BOOKMARK = /\b(bookmark|marcador|signet|lesezeichen|segnalibro)\b/i;
const PAGE = /\b(?:page|página|pagina|seite)\s+(\d+)/i;
const LOC = /\b(?:location|loc\.|posição|posicao|posición|posicion|emplacement|position|pos\.)\s+(\d+)(?:\s*-\s*(\d+))?/i;

/** "Título (Sobrenome, Nome)" → título e autor. O último parêntese é o autor. */
function splitTitle(line: string): { title: string; author: string } {
  const clean = line.replace(/^﻿/, '').trim();
  const m = /^(.*)\(([^()]*)\)\s*$/.exec(clean);
  if (!m || !m[1].trim()) return { title: clean, author: '' };
  return { title: m[1].trim(), author: m[2].trim() };
}

export function parseClippings(text: string): Clipping[] {
  const out: Clipping[] = [];
  for (const block of text.replace(/\r\n?/g, '\n').split(SEPARATOR)) {
    const lines = block.split('\n').map((l) => l.trim());
    while (lines.length && !lines[0]) lines.shift();
    if (lines.length < 2) continue;
    const head = splitTitle(lines[0]);
    const meta = lines[1];
    if (!meta.startsWith('-')) continue;
    const body = lines.slice(2).join('\n').trim();
    if (!body || BOOKMARK.test(meta)) continue;
    const kind: Clipping['kind'] = NOTE.test(meta) && !HIGHLIGHT.test(meta) ? 'note' : 'highlight';
    const page = PAGE.exec(meta)?.[1];
    const loc = LOC.exec(meta);
    out.push({
      ...head,
      kind,
      text: body.replace(/\s+/g, ' '),
      ...(page ? { page: Number(page) } : {}),
      ...(loc ? { loc: [Number(loc[1]), Number(loc[2] ?? loc[1])] as [number, number] } : {}),
    });
  }
  return out;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export interface ClippingBook {
  id: string;
  title: string;
  author: string;
}

export interface ClippingNote {
  bookId: string;
  kind: 'highlight' | 'note';
  quote: string;
  text?: string;
  page: number;
}

export interface ClippingPlan {
  notes: ClippingNote[];
  /** Já estavam nas notas (reimportar o mesmo arquivo não duplica). */
  duplicates: number;
  /** Títulos do Kindle sem livro correspondente na estante. */
  missing: string[];
}

/** Livro da estante para um título do Kindle: título igual, ou um contido no outro (subtítulos), com autor batendo se houver. */
export function matchBook<T extends ClippingBook>(books: readonly T[], title: string, author: string): T | undefined {
  const t = fold(title);
  if (!t) return undefined;
  const a = fold(author);
  const authorOk = (b: T) => !a || !fold(b.author) || a.split(' ').some((w) => w.length > 2 && fold(b.author).includes(w));
  return (
    books.find((b) => fold(b.title) === t && authorOk(b)) ??
    books.find((b) => {
      const bt = fold(b.title);
      return bt.length >= 4 && (t.startsWith(bt) || bt.startsWith(t)) && authorOk(b);
    })
  );
}

/**
 * Decide o que importar. Nota do Kindle que cai dentro da posição de um destaque do mesmo livro vira o
 * comentário desse destaque; nota solta vira uma nota. `existing` evita duplicar o que já foi importado.
 */
export function planClippings(
  clippings: readonly Clipping[],
  books: readonly ClippingBook[],
  existing: readonly { bookId: string; quote: string }[],
): ClippingPlan {
  const seen = new Set(existing.map((n) => `${n.bookId}\u0000${fold(n.quote)}`));
  const notes: ClippingNote[] = [];
  // destaques vistos, inclusive os já importados antes: a nota deles não pode virar nota solta
  const anchors: { bookId: string; loc: [number, number]; note?: ClippingNote }[] = [];
  const missing = new Set<string>();
  let duplicates = 0;

  for (const c of clippings) {
    const book = matchBook(books, c.title, c.author);
    if (!book) {
      missing.add(c.title);
      continue;
    }
    if (c.kind === 'note' && c.loc) {
      const at = c.loc[0];
      const anchor = [...anchors].reverse().find((a) => a.bookId === book.id && at >= a.loc[0] && at <= a.loc[1] + 1);
      if (anchor) {
        if (anchor.note) anchor.note.text = anchor.note.text ? `${anchor.note.text}\n${c.text}` : c.text;
        else duplicates++; // o destaque já tinha sido importado, com a nota junto
        continue;
      }
    }
    const key = `${book.id}\u0000${fold(c.text)}`;
    const duplicate = seen.has(key);
    const note: ClippingNote | undefined = duplicate ? undefined : { bookId: book.id, kind: c.kind, quote: c.text, page: Math.max(0, c.page ?? 0) };
    if (c.kind === 'highlight' && c.loc) anchors.push({ bookId: book.id, loc: c.loc, note });
    if (!note) {
      duplicates++;
      continue;
    }
    seen.add(key);
    notes.push(note);
  }
  return { notes, duplicates, missing: [...missing] };
}
