import type { Book, Note } from '@/domain/types';
import { highlightPalette } from '../../theme/highlights';
import type { Translate } from '@/core/i18n/core';

const day = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Cada linha do trecho vira citação; sem isso, quebras de linha no grifo quebrariam o bloco. */
const quote = (s: string) =>
  s
    .trim()
    .split(/\r?\n/)
    .map((l) => `> ${l.trim()}`)
    .join('\n');

/** Grifos e anotações de um livro em Markdown (Obsidian, Notion, e-mail...). Ordem: página, depois data. */
export function notesToMarkdown(book: Pick<Book, 'title' | 'author'>, notes: Note[], t?: Translate): string {
  const sorted = [...notes].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);
  const out: string[] = [`# ${book.title}`];
  if (book.author) out.push(`*${book.author}*`);
  out.push(`${sorted.length} ${t ? t(sorted.length === 1 ? 'notes.markdown.note' : 'notes.markdown.notes') : sorted.length === 1 ? 'nota' : 'notas'}`);
  for (const n of sorted) {
    out.push('');
    if (n.quote.trim()) out.push(quote(n.quote));
    if (n.text?.trim()) out.push('', n.text.trim());
    const color = n.kind === 'highlight' && n.color ? highlightPalette[n.color] : undefined;
    const kind = n.kind === 'highlight' ? (color ? (t ? t('notes.markdown.highlightWith', { marker: color.marker }) : `grifo ${color.marker}`) : (t ? t('notes.markdown.highlight') : 'grifo')) : (t ? t('notes.markdown.note') : 'nota');
    const page = n.page > 0 ? `, ${t ? t('notes.markdown.page', { n: n.page }) : `pág. ${n.page}`}` : '';
    out.push('', `— ${kind}${page}, ${day(n.createdAt)}`);
  }
  return out.join('\n') + '\n';
}

export const safeFileName = (title: string) =>
  (title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'notas').toLowerCase();

/** Citação pronta para compartilhar como texto: “trecho” — Autor, Título (pág. N). */
export function quoteToShareText(note: Pick<Note, 'quote' | 'text' | 'page'>, book?: Pick<Book, 'title' | 'author'>): string {
  const lines = [`“${note.quote.trim().replace(/\s+/g, ' ')}”`];
  if (note.text?.trim()) lines.push('', note.text.trim());
  const who = [book?.author, book?.title].filter(Boolean).join(', ');
  if (who) lines.push('', `— ${who}${note.page > 0 ? ` (pág. ${note.page})` : ''}`);
  return lines.join('\n');
}

// ---------- Obsidian ----------

/** Nome de arquivo aceito pelo Obsidian (e pelos sistemas de arquivo): tira só o que é proibido, mantém acentos. */
export const vaultFileName = (title: string) =>
  (title.replace(/[\\/:*?"<>|#^\[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Livro');

const yamlString = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ')}"`;
const tagSlug = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * Uma nota de livro para o Obsidian: propriedades (frontmatter), autor como [[link]] e cada grifo
 * como um bloco `> [!quote]` que o tema do Obsidian desenha como cartão. Ordem: página, depois data.
 */
export function notesToObsidian(
  book: Pick<Book, 'title' | 'author' | 'isbn' | 'rating' | 'finishedAt' | 'tags' | 'genre'>,
  notes: Note[],
  t?: Translate,
): { name: string; content: string } {
  const sorted = [...notes].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);
  const tags = ['lume', ...(book.tags ?? []), ...(book.genre ? [book.genre] : [])].map(tagSlug).filter(Boolean);
  const front = ['---', `title: ${yamlString(book.title)}`];
  if (book.author) front.push(`author: ${yamlString(book.author)}`);
  if (book.isbn) front.push(`isbn: ${yamlString(book.isbn)}`);
  if (book.rating > 0) front.push(`rating: ${book.rating}`);
  if (book.finishedAt) front.push(`finished: ${day(book.finishedAt)}`);
  front.push(`highlights: ${sorted.length}`, `tags: [${Array.from(new Set(tags)).join(', ')}]`, 'source: lume', '---');
  const out = [...front, '', `# ${book.title}`];
  if (book.author) out.push(`por [[${vaultFileName(book.author)}]]`);
  for (const n of sorted) {
    const color = n.kind === 'highlight' && n.color ? highlightPalette[n.color] : undefined;
    const page = n.page > 0 ? (t ? t('notes.markdown.page', { n: n.page }) : `pág. ${n.page}`) : '';
    const label = [page, day(n.createdAt), color ? color.marker : ''].filter(Boolean).join(' · ');
    out.push('');
    if (n.quote.trim()) {
      out.push(`> [!quote] ${label}`);
      out.push(...n.quote.trim().split(/\r?\n/).map((l) => `> ${l.trim()}`));
    } else if (label) {
      out.push(`> [!note] ${label}`);
    }
    if (n.text?.trim()) out.push('', n.text.trim());
  }
  return { name: `${vaultFileName(book.title)}.md`, content: out.join('\n') + '\n' };
}

/** Uma nota por livro que tenha grifos ou anotações; livros sem nenhuma ficam de fora. */
export function notesToVault(
  books: readonly (Parameters<typeof notesToObsidian>[0] & { id: string })[],
  notes: readonly Note[],
  t?: Translate,
): { name: string; content: string }[] {
  const files: { name: string; content: string }[] = [];
  const used = new Set<string>();
  for (const book of books) {
    const mine = notes.filter((n) => n.bookId === book.id);
    if (!mine.length) continue;
    const file = notesToObsidian(book, mine, t);
    // dois livros com o mesmo título não podem se sobrescrever
    let name = file.name;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = file.name.replace(/\.md$/, ` (${i}).md`);
    used.add(name.toLowerCase());
    files.push({ ...file, name });
  }
  return files;
}
