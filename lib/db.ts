import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";

import { MIGRATIONS, migrate } from "./migrations";
import { DB_PATH, STORAGE_DIR } from "./paths";
import { ensureSeed } from "./seed";

export { DATA_DIR, DB_PATH, STORAGE_DIR } from "./paths";
export { nowIso } from "./time";

type GlobalWithDb = typeof globalThis & {
  __offertrustDb?: DatabaseSync;
  __offertrustMigrationCount?: number;
};

const globalStore = globalThis as GlobalWithDb;

/**
 * One SQLite connection per process, opened on first use.
 * Schema changes go through lib/migrations.ts so an existing demo database is
 * upgraded in place instead of being deleted.
 */
export function getDb(): DatabaseSync {
  if (globalStore.__offertrustDb) {
    if (globalStore.__offertrustMigrationCount !== MIGRATIONS.length) {
      migrate(globalStore.__offertrustDb);
      globalStore.__offertrustMigrationCount = MIGRATIONS.length;
    }
    return globalStore.__offertrustDb;
  }

  mkdirSync(STORAGE_DIR, { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");

  migrate(db);
  ensureSeed(db);

  globalStore.__offertrustDb = db;
  globalStore.__offertrustMigrationCount = MIGRATIONS.length;
  return db;
}

/** Runs `fn` inside an IMMEDIATE transaction; rolls back on any throw. */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
