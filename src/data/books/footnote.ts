/** Texto visível de um elemento com `id`/`name` no HTML do capítulo (nota de rodapé). Sem DOM. */

export function extractAnchorText(html: string, id: string): string | null {
  const key = id.trim();
  if (!key || key.length > 120) return null;
  const safe = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tagged = new RegExp(
    `<(aside|div|p|li|span|section|article|a|blockquote)\\b[^>]*(?:id|name)\\s*=\\s*["']${safe}["'][^>]*>([\\s\\S]*?)</\\1>`,
    'i',
  );
  const taggedHit = tagged.exec(html);
  const raw = taggedHit?.[2] ?? nearby(html, safe);
  if (!raw) return null;
  const text = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 1600) : null;
}

function nearby(html: string, safeId: string): string | null {
  const open = new RegExp(`<[^>]+(?:id|name)\\s*=\\s*["']${safeId}["'][^>]*>`, 'i').exec(html);
  if (!open) return null;
  const from = open.index + open[0].length;
  const slice = html.slice(from, from + 2000);
  const end = slice.search(/<\/(p|li|div|aside|section|blockquote)>/i);
  return (end >= 0 ? slice.slice(0, end) : slice).replace(/<[^>]+>/g, ' ');
}
