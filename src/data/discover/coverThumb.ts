import { thumbnail } from '@/data/books/metadata';

/**
 * Baixa uma capa remota e a reduz para `data:image/jpeg;base64,...` (~240 px) usando o mesmo
 * pipeline de `Book.thumb` do Lume, para que o livro salvo fique 100% offline e sincronize.
 */
export async function downloadCoverThumb(
  coverUrl?: string,
  headers?: Record<string, string>,
): Promise<string | undefined> {
  if (!coverUrl) return undefined;
  if (coverUrl.startsWith('data:image/')) return coverUrl;
  try {
    const res = await fetch(coverUrl, { headers });
    if (!res.ok) return undefined;
    const buf = await res.arrayBuffer();
    if (!buf.byteLength) return undefined;
    return await thumbnail(new Uint8Array(buf), 'cover.jpg');
  } catch {
    return undefined;
  }
}
