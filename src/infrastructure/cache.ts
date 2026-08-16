import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface CacheRecord<T> {
  value: T;
  fetchedAt: number;
  expiresAt: number;
  isStale: boolean;
}

interface CacheRow {
  value: string;
  fetched_at: number;
  expires_at: number;
}

export interface CacheStore {
  get<T>(key: string, now?: number): CacheRecord<T> | null;
  set<T>(key: string, value: T, ttlMs: number, now?: number): void;
  delete(key: string): void;
  close(): void;
}

export class SqliteCache implements CacheStore {
  private readonly database: DatabaseSync;

  constructor(filename: string) {
    if (filename !== ":memory:") {
      fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
    }
    this.database = new DatabaseSync(filename);
    if (filename !== ":memory:") {
      this.database.exec("PRAGMA journal_mode = WAL");
    }
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS api_cache (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        fetched_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      )
    `);
  }

  get<T>(key: string, now = Date.now()): CacheRecord<T> | null {
    const row = this.database
      .prepare("SELECT value, fetched_at, expires_at FROM api_cache WHERE key = ?")
      .get(key) as CacheRow | undefined;
    if (!row) {
      return null;
    }
    return {
      value: JSON.parse(row.value) as T,
      fetchedAt: row.fetched_at,
      expiresAt: row.expires_at,
      isStale: now >= row.expires_at
    };
  }

  set<T>(key: string, value: T, ttlMs: number, now = Date.now()): void {
    this.database
      .prepare(
        `INSERT INTO api_cache (key, value, fetched_at, expires_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           fetched_at = excluded.fetched_at,
           expires_at = excluded.expires_at`
      )
      .run(key, JSON.stringify(value), now, now + ttlMs);
  }

  delete(key: string): void {
    this.database.prepare("DELETE FROM api_cache WHERE key = ?").run(key);
  }

  close(): void {
    this.database.close();
  }
}
