/** A gravação em lote usa um parâmetro só e preserva a versão mais nova de cada documento. */
export const WRITE_LOCAL_BATCH = `
  INSERT INTO docs (collection, id, json, updated_at, deleted, dirty)
  SELECT value ->> '$.collection', value ->> '$.id', value ->> '$.json',
    value ->> '$.updatedAt', value ->> '$.deleted', 1 FROM json_each(?) WHERE true
  ON CONFLICT(collection, id) DO UPDATE SET
    json = CASE WHEN excluded.deleted = 1 THEN docs.json ELSE excluded.json END,
    updated_at = excluded.updated_at, deleted = excluded.deleted, dirty = 1
  WHERE docs.updated_at <= excluded.updated_at
`;
