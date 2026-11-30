import fs from 'node:fs';
import path from 'node:path';
import type { Config } from '../config.js';
import type { DB } from '../db.js';
import type { BookFormat } from './format.js';

/** Linha da tabela `library_books`. */
export interface LibraryRow {
  id: string;
  title: string;
  author: string;
  description: string;
  language: string;
  genre: string;
  format: BookFormat;
  filename: string;
  mime: string;
  size: number;
  sha256: string;
  has_cover: number;
  cover_mime: string;
  source: string;
  source_ref: string | null;
  added_by: string | null;
  added_at: number;
}

export interface PublicLibraryBook {
  id: string;
  title: string;
  author: string;
  description: string;
  language: string;
  genre: string;
  format: BookFormat;
  filename: string;
  size: number;
  sha256: string;
  hasCover: boolean;
  /** `upload` (publicado por alguém do servidor) ou o id da fonte (`gutenberg`, `openlibrary`, um OPDS). */
  source: string;
  addedAt: number;
  addedByName: string | null;
  /** Quem pediu a lista foi quem publicou (pode remover). */
  mine: boolean;
}

export type NewBook = Omit<LibraryRow, 'added_at'>;

const COLS = 'b.*, u.display_name AS added_by_name';

export function createLibraryStore(db: DB, config: Config) {
  const root = path.join(config.dataDir, 'library');
  fs.mkdirSync(root, { recursive: true });

  const fileOf = (id: string) => path.join(root, id);
  const coverOf = (id: string) => path.join(root, `${id}.cover`);

  type Joined = LibraryRow & { added_by_name: string | null };
  const toPublic = (r: Joined, me?: string): PublicLibraryBook => ({
    id: r.id, title: r.title, author: r.author, description: r.description, language: r.language, genre: r.genre,
    format: r.format, filename: r.filename, size: r.size, sha256: r.sha256, hasCover: r.has_cover === 1,
    source: r.source, addedAt: r.added_at, addedByName: r.added_by_name, mine: !!me && r.added_by === me,
  });

  return {
    root,
    fileOf,
    coverOf,
    toPublic,

    get: (id: string) => db.prepare(`SELECT ${COLS} FROM library_books b LEFT JOIN users u ON u.id = b.added_by WHERE b.id = ?`).get(id) as Joined | undefined,
    bySha: (sha: string) => db.prepare(`SELECT ${COLS} FROM library_books b LEFT JOIN users u ON u.id = b.added_by WHERE b.sha256 = ?`).get(sha) as Joined | undefined,
    bySource: (source: string, ref: string) =>
      db.prepare(`SELECT ${COLS} FROM library_books b LEFT JOIN users u ON u.id = b.added_by WHERE b.source = ? AND b.source_ref = ?`).get(source, ref) as Joined | undefined,

    /** Busca por título ou autor (sem diferenciar maiúscula). `%` e `_` do texto digitado valem como letras. */
    list(q: string, limit: number, offset: number, me?: string, filters: { author?: string; genre?: string } = {}) {
      const query = q.trim();
      const useTrigram = [...query].length >= 3;
      const search = useTrigram
        ? { match: `"${query.replace(/"/g, '""')}"` }
        : { like: `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%` };
      const conditions = [];
      if (query) conditions.push(useTrigram
        ? 'b.rowid IN (SELECT rowid FROM library_search WHERE library_search MATCH @match)'
        : `(b.title LIKE @like ESCAPE '\\' OR b.author LIKE @like ESCAPE '\\')`);
      if (filters.author) conditions.push('b.author = @author');
      if (filters.genre) conditions.push('b.genre = @genre');
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const params = { ...(query ? search : {}), ...filters };
      const total = (db.prepare(`SELECT COUNT(*) AS n FROM library_books b ${where}`).get(params) as { n: number }).n;
      const rows = db
        .prepare(`SELECT ${COLS} FROM library_books b LEFT JOIN users u ON u.id = b.added_by ${where} ORDER BY b.added_at DESC, b.id DESC LIMIT @limit OFFSET @offset`)
        .all({ ...params, limit, offset }) as Joined[];
      return { books: rows.map((r) => toPublic(r, me)), total };
    },

    facets(field: 'author' | 'genre', limit: number, offset: number) {
      const column = field === 'author' ? 'author' : 'genre';
      return db.prepare(`SELECT DISTINCT ${column} AS name FROM library_books WHERE ${column} != ''
        ORDER BY ${column} COLLATE NOCASE, ${column} LIMIT ? OFFSET ?`).all(limit, offset) as { name: string }[];
    },

    insert(b: Omit<NewBook, 'has_cover' | 'cover_mime'>, tmp: string, cover: { bytes: Buffer; mime: string } | null): Joined {
      const file = fileOf(b.id);
      const coverPath = coverOf(b.id);
      fs.renameSync(tmp, file);
      try {
        if (cover) fs.writeFileSync(coverPath, cover.bytes);
        db.prepare(
          `INSERT INTO library_books (id, title, author, description, language, genre, format, filename, mime, size, sha256, has_cover, cover_mime, source, source_ref, added_by, added_at)
           VALUES (@id, @title, @author, @description, @language, @genre, @format, @filename, @mime, @size, @sha256, @has_cover, @cover_mime, @source, @source_ref, @added_by, @added_at)`,
        ).run({ ...b, has_cover: cover ? 1 : 0, cover_mime: cover?.mime ?? '', added_at: Date.now() });
      } catch (e) {
        fs.rmSync(file, { force: true });
        fs.rmSync(coverPath, { force: true });
        throw e;
      }
      return this.get(b.id)!;
    },

    remove(id: string) {
      db.prepare('DELETE FROM library_books WHERE id = ?').run(id);
      fs.rmSync(fileOf(id), { force: true });
      fs.rmSync(coverOf(id), { force: true });
    },

    /** Importações de fontes externas que uma pessoa fez na última hora (para o limite por hora). */
    importsLastHour: (userId: string) =>
      (db.prepare("SELECT COUNT(*) AS n FROM library_books WHERE added_by = ? AND source != 'upload' AND added_at > ?").get(userId, Date.now() - 3_600_000) as { n: number }).n,
  };
}

export type LibraryStore = ReturnType<typeof createLibraryStore>;

/** Tipo de imagem pelos primeiros bytes (a capa vem de fora e não se confia no Content-Type). */
export function imageMime(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}
