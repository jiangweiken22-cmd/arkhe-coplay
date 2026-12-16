import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { env } from "../lib/env";
import * as schema from "@db/schema";
import * as relations from "@db/relations";

const fullSchema = { ...schema, ...relations };

export type AppDb = ReturnType<typeof drizzle<typeof fullSchema>>;

let sqliteInstance: Database.Database | undefined;
let dbInstance: AppDb | undefined;
let currentDbUrl: string | undefined;

export function resolveSqlitePath(rawUrl?: string): string {
  const url = (rawUrl ?? process.env.DATABASE_URL ?? env.databaseUrl ?? "./data/coplay.sqlite").trim();
  if (!url || url === ":memory:" || url === "file::memory:") {
    return ":memory:";
  }
  const stripped = url.startsWith("file:") ? url.slice("file:".length) : url;
  return path.resolve(process.cwd(), stripped);
}

export function getSqlite(): Database.Database {
  const resolved = resolveSqlitePath();
  if (sqliteInstance && currentDbUrl === resolved) {
    return sqliteInstance;
  }
  if (sqliteInstance) {
    try {
      sqliteInstance.close();
    } catch {
      // ignore close errors during reconnect
    }
    sqliteInstance = undefined;
    dbInstance = undefined;
  }
  if (resolved !== ":memory:") {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }
  const sqlite = new Database(resolved);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  sqliteInstance = sqlite;
  currentDbUrl = resolved;
  return sqlite;
}

export function getDb(): AppDb {
  const sqlite = getSqlite();
  if (!dbInstance) {
    dbInstance = drizzle(sqlite, { schema: fullSchema });
  }
  return dbInstance;
}

export function closeDb(): void {
  if (sqliteInstance) {
    try {
      sqliteInstance.close();
    } catch {
      // ignore
    }
  }
  sqliteInstance = undefined;
  dbInstance = undefined;
  currentDbUrl = undefined;
}
