import Database from 'better-sqlite3';

export type DB = Database.Database;

/**
 * Migrações em ordem. NUNCA edite uma já publicada: acrescente uma nova no fim.
 * A posição na lista é a versão (`PRAGMA user_version`).
 */
const MIGRATIONS: string[] = [
  /* 1 — base */ `
  CREATE TABLE users (
    id            TEXT PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name  TEXT NOT NULL,
    pass_hash     TEXT NOT NULL,
    avatar_color  TEXT NOT NULL DEFAULT '#C8372D',
    share         INTEGER NOT NULL DEFAULT 1,
    is_admin      INTEGER NOT NULL DEFAULT 0,
    disabled      INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL
  );

  CREATE TABLE sessions (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   TEXT NOT NULL UNIQUE,
    device_name  TEXT NOT NULL DEFAULT '',
    created_at   INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    expires_at   INTEGER NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);

  CREATE TABLE invites (
    code       TEXT PRIMARY KEY,
    created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    used_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
    used_at    INTEGER
  );

  -- Todas as coleções do app (livros, notas, sessões, preferências...) em uma tabela.
  -- Coleção nova no app = zero migração aqui.
  CREATE TABLE docs (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    collection TEXT NOT NULL,
    id         TEXT NOT NULL,
    data       TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted    INTEGER NOT NULL DEFAULT 0,
    seq        INTEGER NOT NULL,
    PRIMARY KEY (user_id, collection, id)
  );
  CREATE INDEX docs_seq ON docs(user_id, seq);

  CREATE TABLE counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
  INSERT INTO counters (name, value) VALUES ('seq', 0);

  CREATE TABLE files (
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id     TEXT NOT NULL,
    filename    TEXT NOT NULL,
    mime        TEXT NOT NULL,
    size        INTEGER NOT NULL,
    sha256      TEXT NOT NULL,
    uploaded_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, book_id)
  );

  -- Projeção das sessões de leitura (vem dos docs da coleção "sessions").
  -- Um registro por aparelho, por dia e por livro, então vários aparelhos somam em vez de se sobrescrever.
  CREATE TABLE reading_days (
    user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day       TEXT NOT NULL,
    book_id   TEXT NOT NULL,
    device_id TEXT NOT NULL,
    minutes   INTEGER NOT NULL,
    pages     INTEGER NOT NULL,
    PRIMARY KEY (user_id, day, book_id, device_id)
  );
  CREATE INDEX reading_days_day ON reading_days(day);

  CREATE TABLE activity (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type    TEXT NOT NULL,
    ref     TEXT NOT NULL,
    payload TEXT NOT NULL,
    at      INTEGER NOT NULL,
    UNIQUE (user_id, type, ref)
  );
  CREATE INDEX activity_at ON activity(at);
  `,

  /* 2 — catálogo compartilhado do servidor (todas as contas veem os mesmos livros) */ `
  CREATE TABLE library_books (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    author      TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    language    TEXT NOT NULL DEFAULT '',
    genre       TEXT NOT NULL DEFAULT '',
    format      TEXT NOT NULL,
    filename    TEXT NOT NULL,
    mime        TEXT NOT NULL,
    size        INTEGER NOT NULL,
    sha256      TEXT NOT NULL UNIQUE,
    has_cover   INTEGER NOT NULL DEFAULT 0,
    cover_mime  TEXT NOT NULL DEFAULT '',
    source      TEXT NOT NULL,
    source_ref  TEXT,
    added_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
    added_at    INTEGER NOT NULL
  );
  -- o mesmo livro da mesma fonte entra uma vez só
  CREATE UNIQUE INDEX library_source ON library_books(source, source_ref) WHERE source_ref IS NOT NULL;
  CREATE INDEX library_added ON library_books(added_at);
  `,

  /* 3 — busca rápida por trechos do título e do autor */ `
  CREATE VIRTUAL TABLE library_search USING fts5(
    title,
    author,
    content='library_books',
    content_rowid='rowid',
    tokenize='trigram'
  );
  INSERT INTO library_search(library_search) VALUES ('rebuild');

  CREATE TRIGGER library_search_insert AFTER INSERT ON library_books BEGIN
    INSERT INTO library_search(rowid, title, author) VALUES (new.rowid, new.title, new.author);
  END;
  CREATE TRIGGER library_search_delete AFTER DELETE ON library_books BEGIN
    INSERT INTO library_search(library_search, rowid, title, author)
    VALUES ('delete', old.rowid, old.title, old.author);
  END;
  CREATE TRIGGER library_search_update AFTER UPDATE OF title, author ON library_books BEGIN
    INSERT INTO library_search(library_search, rowid, title, author)
    VALUES ('delete', old.rowid, old.title, old.author);
    INSERT INTO library_search(rowid, title, author) VALUES (new.rowid, new.title, new.author);
  END;
  `,

  /* 4 — um link OPDS de leitura revogável por conta */ `
  CREATE TABLE opds_tokens (
    user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash   TEXT NOT NULL UNIQUE,
    created_at   INTEGER NOT NULL,
    last_used_at INTEGER,
    revoked_at   INTEGER
  );
  `,

  /* 5 — escolhas de publicação no feed */ `
  CREATE TABLE feed_preferences (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    books INTEGER NOT NULL DEFAULT 0,
    reviews INTEGER NOT NULL DEFAULT 0,
    goals INTEGER NOT NULL DEFAULT 0
  );
  `,

  /* 6 — diagnósticos que a pessoa decidiu enviar pelo app */ `
  CREATE TABLE diagnostics (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    app_version TEXT NOT NULL DEFAULT '',
    platform    TEXT NOT NULL DEFAULT '',
    logs        TEXT NOT NULL,
    created_at  INTEGER NOT NULL
  );
  CREATE INDEX diagnostics_created ON diagnostics(created_at);
  `,

  /* 7 — sincronização com o KOReader (kosync) */ `
  CREATE TABLE kosync_keys (
    user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    key_hash   TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE kosync_progress (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document   TEXT NOT NULL,
    progress   TEXT NOT NULL,
    percentage REAL NOT NULL,
    device     TEXT NOT NULL DEFAULT '',
    device_id  TEXT NOT NULL DEFAULT '',
    timestamp  INTEGER NOT NULL,
    PRIMARY KEY (user_id, document)
  );
  -- partial MD5 do KOReader de cada arquivo conhecido, pelo sha256 (calculado uma vez)
  CREATE TABLE kosync_hashes (
    sha256 TEXT PRIMARY KEY,
    md5    TEXT NOT NULL
  );
  CREATE INDEX kosync_hashes_md5 ON kosync_hashes(md5);
  `,

  /* 8 — TOTP (2FA) */ `
  ALTER TABLE users ADD COLUMN totp_secret TEXT;
  ALTER TABLE users ADD COLUMN totp_pending TEXT;
  `,
];

export function openDb(file: string): DB {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

function migrate(db: DB) {
  const current = db.pragma('user_version', { simple: true }) as number;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}

export function nextSeq(db: DB): number {
  const row = db.prepare("UPDATE counters SET value = value + 1 WHERE name = 'seq' RETURNING value").get() as { value: number };
  return row.value;
}
