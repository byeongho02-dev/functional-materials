import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

// The same service uses the D1 prepare/bind/first/all/run/batch contract in Workers.
export function openDatabase(path, { migrate = true } = {}) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const sqlite = new DatabaseSync(path);
  if (path !== ':memory:') chmodSync(path, 0o600);
  sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  if (migrate && !sqlite.prepare("SELECT name FROM sqlite_master WHERE name='exam_users'").get()) {
    sqlite.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  }
  if (migrate) {
    sqlite.exec('CREATE TABLE IF NOT EXISTS exam_schema_migrations(name TEXT PRIMARY KEY)');
    for (const name of readdirSync(new URL('./migrations/', import.meta.url)).filter(n => n.endsWith('.sql')).sort()) {
      if (sqlite.prepare('SELECT name FROM exam_schema_migrations WHERE name=?').get(name)) continue;
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        sqlite.exec(readFileSync(new URL('./migrations/' + name, import.meta.url), 'utf8'));
        sqlite.prepare('INSERT INTO exam_schema_migrations(name) VALUES(?)').run(name);
        sqlite.exec('COMMIT');
      } catch (err) { sqlite.exec('ROLLBACK'); throw err; }
    }
  }
  const wrap = (sql, args = []) => ({
    bind(...params) { return wrap(sql, params); },
    async first() { return sqlite.prepare(sql).get(...args) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...args) }; },
    async run() { const meta = sqlite.prepare(sql).run(...args); return { meta: { changes: Number(meta.changes) } }; },
    _run() { const meta = sqlite.prepare(sql).run(...args); return { meta: { changes: Number(meta.changes) } }; },
  });
  return { prepare: wrap, async batch(statements) {
    sqlite.exec('BEGIN IMMEDIATE');
    try { const results = statements.map(s => s._run()); sqlite.exec('COMMIT'); return results; }
    catch (err) { sqlite.exec('ROLLBACK'); throw err; }
  }, close() { sqlite.close(); } };
}
