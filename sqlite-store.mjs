import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export class SqliteStore {
  constructor(dir = "data") {
    fs.mkdirSync(dir, { recursive: true });
    this.db = new Database(path.join(dir, "local-server.sqlite"));
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS kv (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS characters (id TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS saves (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS battles (char TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
  }

  get(name) {
    const row = this.db.prepare("SELECT value FROM kv WHERE name=?").get(name);
    if (!row) return null;
    return JSON.parse(row.value);
  }

  set(name, value) {
    this.db.prepare("INSERT INTO kv(name,value) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value")
      .run(name, JSON.stringify(value));
  }

  backup(destination) {
    return this.db.backup(destination);
  }

  close() { this.db.close(); }
}
