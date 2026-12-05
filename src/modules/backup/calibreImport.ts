import { Directory, File } from 'expo-file-system';
import { uid } from '@/core/date';
import { calibreBookPatch, parseCalibreOpf } from '@/data/calibre';
import { thumbnail } from '@/data/books/metadata';
import { docStore } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import { booksSnapshot } from '@/domain/books';
import { importDownloaded } from '@/data/server/files';
import type { Book } from '@/domain/types';
import { COVERS, SHAPES } from '@/data/server/files';

const entriesOf = (dir: Directory) => dir.list() as Array<File | Directory>;

function listDeep(dir: Directory, depth = 0): File[] {
  if (depth > 6) return [];
  const out: File[] = [];
  for (const item of entriesOf(dir)) {
    if (item instanceof File) out.push(item);
    else if (item instanceof Directory) out.push(...listDeep(item, depth + 1));
  }
  return out;
}

function parentDir(file: File): Directory | null {
  const uri = file.uri.replace(/\/+$/, '');
  const cut = uri.lastIndexOf('/');
  if (cut < 8) return null;
  return new Directory(uri.slice(0, cut));
}

/** Importa uma pasta do Calibre (metadata.opf + arquivos + capa). */
export async function importCalibreFolder(): Promise<{ added: number; skipped: number; failed: number }> {
  const root = await Directory.pickDirectoryAsync();
  const files = listDeep(root);
  const opfs = files.filter((f) => f.name.toLowerCase() === 'metadata.opf');
  if (opfs.length === 0) throw new Error('Não achei metadata.opf. Escolha a pasta da biblioteca do Calibre.');
  const existing = booksSnapshot();
  const seen = new Set(existing.map((b) => `${b.title.toLowerCase()}|${b.author.toLowerCase()}`));
  let added = 0;
  let skipped = 0;
  let failed = 0;
  for (const opf of opfs) {
    try {
      const folder = parentDir(opf);
      if (!folder) {
        skipped++;
        continue;
      }
      const siblings = entriesOf(folder).filter((i): i is File => i instanceof File);
      const info = parseCalibreOpf(
        await opf.text(),
        siblings.map((f) => f.name),
        folder.uri,
      );
      if (!info) {
        skipped++;
        continue;
      }
      const key = `${info.title.toLowerCase()}|${info.author.toLowerCase()}`;
      if (seen.has(key)) {
        skipped++;
        continue;
      }
      seen.add(key);
      const readable = info.files[0] ? siblings.find((f) => f.name === info.files[0]) : undefined;
      if (readable) {
        const result = await importDownloaded([{ uri: readable.uri, name: readable.name, size: readable.size }]);
        const book = result.added[0];
        if (book) {
          const coverFile = info.cover ? siblings.find((f) => f.name === info.cover) : undefined;
          let thumb = book.thumb;
          if (coverFile) {
            try {
              const handle = coverFile.open();
              let raw: Uint8Array;
              try {
                raw = await handle.readBytes(Math.min(coverFile.size, 4 * 1024 * 1024));
              } finally {
                handle.close();
              }
              thumb = await thumbnail(raw, coverFile.name) ?? thumb;
            } catch {
              /* capa ilegível */
            }
          }
          await docStore.put(COLL.books, { ...book, ...calibreBookPatch(info), ...(thumb ? { thumb } : {}) });
          added++;
          continue;
        }
      }
      const [bg, fg] = COVERS[added % COVERS.length];
      const book: Book = {
        id: uid('bk'),
        title: info.title,
        author: info.author,
        genre: 'Importados',
        pages: 0,
        read: 0,
        rating: 0,
        description: info.description ?? '',
        cover: { bg, fg, shape: SHAPES[added % SHAPES.length] },
        format: 'epub',
        addedAt: Date.now(),
        ...calibreBookPatch(info),
      };
      await docStore.put(COLL.books, book);
      added++;
    } catch {
      failed++;
    }
  }
  return { added, skipped, failed };
}
