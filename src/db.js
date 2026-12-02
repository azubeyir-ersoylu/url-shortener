import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS links (
    id              INTEGER PRIMARY KEY,
    code            TEXT    UNIQUE NOT NULL,
    url             TEXT    NOT NULL,
    clicks          INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT    NOT NULL,
    last_clicked_at TEXT
  );
`;

/**
 * Opens (and if needed creates) the SQLite database and returns a small
 * "link store" object. Every query is a prepared statement with bound
 * parameters; no SQL is ever built by string concatenation.
 *
 * @param {string} dbPath file path, or ":memory:" for a throwaway database
 */
export function openDatabase(dbPath) {
  const inMemory = dbPath === ':memory:';
  if (!inMemory) {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new Database(dbPath);
  if (!inMemory) db.pragma('journal_mode = WAL');
  db.exec(SCHEMA);

  const stmt = {
    insert: db.prepare(
      'INSERT INTO links (code, url, created_at) VALUES (?, ?, ?) RETURNING *',
    ),
    findByCode: db.prepare('SELECT * FROM links WHERE code = ?'),
    // One atomic statement: no read-modify-write race between concurrent clicks.
    recordClick: db.prepare(
      `UPDATE links
          SET clicks = clicks + 1, last_clicked_at = ?
        WHERE code = ?
        RETURNING url`,
    ),
    list: db.prepare('SELECT * FROM links ORDER BY id DESC LIMIT ? OFFSET ?'),
    count: db.prepare('SELECT COUNT(*) AS total FROM links'),
    remove: db.prepare('DELETE FROM links WHERE code = ?'),
  };

  return {
    /** Inserts a link; throws a SQLITE_CONSTRAINT_UNIQUE error if the code exists. */
    insert(code, url) {
      return stmt.insert.get(code, url, new Date().toISOString());
    },
    findByCode(code) {
      return stmt.findByCode.get(code);
    },
    /** Increments the click counter and returns the target URL, or undefined. */
    recordClick(code) {
      return stmt.recordClick.get(new Date().toISOString(), code)?.url;
    },
    list(limit, offset) {
      return stmt.list.all(limit, offset);
    },
    count() {
      return stmt.count.get().total;
    },
    /** Returns true if a row was deleted. */
    remove(code) {
      return stmt.remove.run(code).changes > 0;
    },
    close() {
      if (db.open) db.close();
    },
  };
}

export function isUniqueViolation(err) {
  return err?.code === 'SQLITE_CONSTRAINT_UNIQUE';
}
