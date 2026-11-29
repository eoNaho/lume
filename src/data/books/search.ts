import { decodeEntities } from './epub';

/** HTML de capítulo → texto corrido (sem script, estilo e marcação). */
export function htmlToText(html: string): string {
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? html;
  return decodeEntities(
    body
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|h[1-6]|li|br|tr)>|<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Minúsculas e sem acento, mantendo o MESMO tamanho do texto (um caractere vira um caractere), para os índices baterem. */
export function fold(s: string): string {
  let out = '';
  for (const ch of s) {
    if (ch.length > 1) {
      out += ch; // fora do plano básico (emoji etc.): não mexe, para os índices continuarem batendo
      continue;
    }
    const base = ch.normalize('NFD')[0] ?? ch;
    out += base.toLowerCase().length === 1 ? base.toLowerCase() : ch;
  }
  return out;
}

/** Trechos onde `query` aparece (sem diferenciar maiúscula ou acento), cada um com um pouco de contexto. */
export function findSnippets(text: string, query: string, max = 3, context = 40): string[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const hay = fold(text);
  const out: string[] = [];
  let from = 0;
  while (out.length < max) {
    const i = hay.indexOf(q, from);
    if (i < 0) break;
    const start = Math.max(0, i - context);
    const end = Math.min(text.length, i + q.length + context);
    out.push(`${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`);
    from = i + q.length;
  }
  return out;
}
