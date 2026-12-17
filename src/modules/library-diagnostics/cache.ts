import { Directory, File, Paths } from 'expo-file-system';

/** Só mexe no que está parado há mais de uma hora: não pega arquivo de uma importação ou da voz em andamento. */
const MIN_AGE_MS = 60 * 60 * 1000;

interface CacheEntry {
  item: File | Directory;
  size: number;
  old: boolean;
}

function entries(): CacheEntry[] {
  const out: CacheEntry[] = [];
  for (const item of Paths.cache.list() as Array<File | Directory>) {
    try {
      const modified = item instanceof File ? item.modificationTime : null;
      out.push({ item, size: item.size ?? 0, old: modified === null ? true : Date.now() - modified > MIN_AGE_MS });
    } catch {
      /* sumiu enquanto listava */
    }
  }
  return out;
}

/** Bytes na pasta de cache do app (cópias temporárias, áudio da voz, arquivos de compartilhar). */
export const cacheBytes = () => entries().reduce((total, e) => total + e.size, 0);

/** Apaga o que está parado há mais de uma hora. Devolve quantos bytes liberou. */
export function clearCache(): number {
  let freed = 0;
  for (const e of entries()) {
    if (!e.old) continue;
    try {
      e.item.delete();
      freed += e.size;
    } catch {
      /* em uso: fica para a próxima */
    }
  }
  return freed;
}
