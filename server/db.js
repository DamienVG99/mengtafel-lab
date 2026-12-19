// Kleine D1-compatibele laag over node:sqlite, zodat src/worker.js ongewijzigd kan draaien.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

class Statement {
  constructor(db, sql, args = []) {
    this.db = db;
    this.sql = sql;
    this.args = args;
  }
  bind(...args) {
    return new Statement(this.db, this.sql, args.map(a => (a === undefined ? null : typeof a === 'boolean' ? Number(a) : a)));
  }
  _stmt() {
    return this.db.raw.prepare(this.sql);
  }
  _first() {
    return this._stmt().get(...this.args) ?? null;
  }
  _all() {
    return this._stmt().all(...this.args);
  }
  _run() {
    const r = this._stmt().run(...this.args);
    return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  async first(col) {
    const row = this._first();
    return col && row ? row[col] : row;
  }
  async all() {
    return { success: true, results: this._all() };
  }
  async run() {
    return this._run();
  }
}

class Database {
  constructor(file) {
    this.raw = new DatabaseSync(file);
    this.raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  }
  prepare(sql) {
    return new Statement(this, sql);
  }
  async batch(stmts) {
    this.raw.exec('BEGIN');
    try {
      const out = stmts.map(s => s._run());
      this.raw.exec('COMMIT');
      return out;
    } catch (e) {
      this.raw.exec('ROLLBACK');
      throw e;
    }
  }
  async exec(sql) {
    this.raw.exec(sql);
  }
  close() {
    this.raw.close();
  }
}

export function openDatabase(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return new Database(file);
}

// Past de migraties uit migrations/ toe, net als `wrangler d1 migrations apply`.
export function migrate(db, dir) {
  db.raw.exec(`CREATE TABLE IF NOT EXISTS d1_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const done = new Set(db.raw.prepare('SELECT name FROM d1_migrations').all().map(r => r.name));
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    db.raw.exec('BEGIN');
    try {
      db.raw.exec(sql);
      db.raw.prepare('INSERT INTO d1_migrations (name) VALUES (?)').run(f);
      db.raw.exec('COMMIT');
      console.log(`Migratie toegepast: ${f}`);
    } catch (e) {
      db.raw.exec('ROLLBACK');
      throw new Error(`Migratie ${f} mislukt: ${e.message}`);
    }
  }
}
