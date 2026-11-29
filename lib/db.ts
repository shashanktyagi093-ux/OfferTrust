import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";

import { DATA_DIR, DB_PATH, STORAGE_DIR } from "./paths";
import { ensureSeed } from "./seed";

export { DATA_DIR, DB_PATH, STORAGE_DIR };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  platform_role TEXT NOT NULL CHECK (platform_role IN ('CANDIDATE','HR','ADMIN','COORDINATOR')),
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL UNIQUE,
  approval_status TEXT NOT NULL CHECK (approval_status IN ('PENDING','APPROVED','SUSPENDED')),
  website         TEXT,
  created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  id                   TEXT PRIMARY KEY,
  user_id              TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id               TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_role             TEXT NOT NULL CHECK (org_role IN ('RECRUITER','HR','ADMIN')),
  is_authorized_issuer INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL,
  UNIQUE (user_id, org_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offers (
  id                TEXT PRIMARY KEY,
  org_id            TEXT NOT NULL REFERENCES organizations(id),
  candidate_user_id TEXT NOT NULL REFERENCES users(id),
  reference         TEXT NOT NULL,
  role_title        TEXT,
  status            TEXT NOT NULL DEFAULT 'OFFERED',
  created_at        TEXT NOT NULL,
  UNIQUE (org_id, reference)
);

CREATE TABLE IF NOT EXISTS documents (
  id            TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  org_id        TEXT REFERENCES organizations(id),
  offer_id      TEXT REFERENCES offers(id),
  filename      TEXT NOT NULL,
  mime          TEXT NOT NULL,
  byte_size     INTEGER NOT NULL,
  sha256        TEXT NOT NULL,
  storage_key   TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_documents_org ON documents(org_id);
CREATE INDEX IF NOT EXISTS idx_offers_candidate ON offers(candidate_user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
`;

type GlobalWithDb = typeof globalThis & { __offertrustDb?: DatabaseSync };

const globalStore = globalThis as GlobalWithDb;

/**
 * Single SQLite connection per process, created on first use.
 * Uses Node's built-in `node:sqlite` so the demo needs no native build step.
 */
export function getDb(): DatabaseSync {
  if (globalStore.__offertrustDb) return globalStore.__offertrustDb;

  mkdirSync(STORAGE_DIR, { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  ensureSeed(db);

  globalStore.__offertrustDb = db;
  return db;
}

export function nowIso(): string {
  return new Date().toISOString();
}
