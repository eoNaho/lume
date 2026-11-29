import { resolvePath } from './epub';

/** O que fazer com um link tocado dentro de um capítulo de EPUB. */
export type LinkTarget =
  | { kind: 'external'; url: string }
  /** Outro capítulo do livro (índice na espinha), opcionalmente em um ponto (`id` do elemento). */
  | { kind: 'chapter'; index: number; anchor?: string }
  /** Um ponto do próprio capítulo (nota de rodapé, "voltar ao texto"). */
  | { kind: 'anchor'; anchor: string };

const EXTERNAL = /^(https?:|mailto:|tel:)/i;

/** Resolve o `href` de um link do capítulo `fromPath`. Devolve null para o que não dá para abrir (arquivo fora da espinha, esquemas estranhos). */
export function resolveLink(href: string, fromPath: string, spinePaths: readonly string[]): LinkTarget | null {
  const raw = href.trim();
  if (!raw) return null;
  if (EXTERNAL.test(raw)) return { kind: 'external', url: raw };
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return null; // javascript:, file:, data:...

  const hash = raw.indexOf('#');
  const pathPart = hash >= 0 ? raw.slice(0, hash) : raw;
  const anchor = hash >= 0 ? safeDecode(raw.slice(hash + 1)) || undefined : undefined;

  if (!pathPart) return anchor ? { kind: 'anchor', anchor } : null;
  const index = spinePaths.indexOf(resolvePath(fromPath, pathPart));
  if (index < 0) return null;
  return anchor ? { kind: 'chapter', index, anchor } : { kind: 'chapter', index };
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
