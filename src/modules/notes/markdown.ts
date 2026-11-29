import type { Book, Note } from '@/domain/types';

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
export function notesToMarkdown(book: Pick<Book, 'title' | 'author'>, notes: Note[]): string {
  const sorted = [...notes].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);
  const out: string[] = [`# ${book.title}`];
  if (book.author) out.push(`*${book.author}*`);
  out.push(`${sorted.length} ${sorted.length === 1 ? 'nota' : 'notas'}`);
  for (const n of sorted) {
    out.push('');
    if (n.quote.trim()) out.push(quote(n.quote));
    if (n.text?.trim()) out.push('', n.text.trim());
    out.push('', `— ${n.kind === 'highlight' ? 'grifo' : 'nota'}${n.page > 0 ? `, pág. ${n.page}` : ''}, ${day(n.createdAt)}`);
  }
  return out.join('\n') + '\n';
}

export const safeFileName = (title: string) =>
  (title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'notas').toLowerCase();
