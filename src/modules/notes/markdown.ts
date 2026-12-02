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
