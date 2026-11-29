import type { DatabaseSync } from "node:sqlite";

import { nowIso } from "./time";

/**
 * Ordered, append-only migrations.
 *
 * Rules:
 *  - Never edit a migration that has shipped. Add a new one.
 *  - Each migration runs inside a transaction and is recorded in
 *    schema_migrations, so an existing var/offertrust.db upgrades in place.
 *  - Statements should still be idempotent where cheap (IF NOT EXISTS) so a
 *    half-created local file can recover.
 */

const MIGRATION_1_PHASE1 = `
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

const MIGRATION_2_OFFICIAL_OFFERS = `
-- A stable offer record. Its terms live in immutable versions; this row only
-- points at the current one, so history can never be rewritten in place.
ALTER TABLE offers ADD COLUMN current_version_id TEXT;
ALTER TABLE offers ADD COLUMN updated_at TEXT;

CREATE TABLE IF NOT EXISTS offer_versions (
  id                  TEXT PRIMARY KEY,
  offer_id            TEXT NOT NULL REFERENCES offers(id),
  version_no          INTEGER NOT NULL,
  issued_by_user_id   TEXT NOT NULL REFERENCES users(id),
  issued_at           TEXT NOT NULL,
  role_title          TEXT NOT NULL,
  level               TEXT,
  location            TEXT,
  employment_type     TEXT NOT NULL,
  currency            TEXT NOT NULL,
  pay_period          TEXT NOT NULL,
  fixed_pay_paise     INTEGER NOT NULL,
  variable_pay_paise  INTEGER NOT NULL DEFAULT 0,
  joining_bonus_paise INTEGER NOT NULL DEFAULT 0,
  equity_value_paise  INTEGER NOT NULL DEFAULT 0,
  ctc_total_paise     INTEGER NOT NULL,
  joining_date        TEXT NOT NULL,
  document_id         TEXT REFERENCES documents(id),
  content_hash        TEXT NOT NULL,
  created_at          TEXT NOT NULL,
  UNIQUE (offer_id, version_no)
);

CREATE INDEX IF NOT EXISTS idx_versions_offer ON offer_versions(offer_id, version_no);

-- Append-only: a published version can never be edited or deleted, including by
-- a future bug or a manual SQL session.
CREATE TRIGGER IF NOT EXISTS offer_versions_immutable_update
BEFORE UPDATE ON offer_versions
BEGIN
  SELECT RAISE(ABORT, 'offer_versions is append-only');
END;

CREATE TRIGGER IF NOT EXISTS offer_versions_immutable_delete
BEFORE DELETE ON offer_versions
BEGIN
  SELECT RAISE(ABORT, 'offer_versions is append-only');
END;

-- Hash-chained audit trail. Each entry commits to the previous entry, so
-- removing or altering history breaks the chain (surfaced in Phase 5).
CREATE TABLE IF NOT EXISTS audit_events (
  seq           INTEGER PRIMARY KEY AUTOINCREMENT,
  id            TEXT NOT NULL UNIQUE,
  actor_user_id TEXT,
  actor_role    TEXT NOT NULL,
  action        TEXT NOT NULL,
  entity_type   TEXT NOT NULL,
  entity_id     TEXT NOT NULL,
  payload_json  TEXT NOT NULL,
  prev_hash     TEXT NOT NULL,
  entry_hash    TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at);

CREATE TABLE IF NOT EXISTS org_approvals (
  id                 TEXT PRIMARY KEY,
  org_id             TEXT NOT NULL REFERENCES organizations(id),
  decided_by_user_id TEXT NOT NULL REFERENCES users(id),
  decision           TEXT NOT NULL CHECK (decision IN ('APPROVED','REJECTED','SUSPENDED')),
  reason             TEXT NOT NULL,
  created_at         TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_org_approvals_org ON org_approvals(org_id);

CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  link       TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
`;

interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  { version: 1, name: "phase1_foundation", sql: MIGRATION_1_PHASE1 },
  { version: 2, name: "phase2_official_offers", sql: MIGRATION_2_OFFICIAL_OFFERS },
];

export function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    INTEGER PRIMARY KEY,
      name       TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    (
      db.prepare("SELECT version FROM schema_migrations").all() as Array<{
        version: number;
      }>
    ).map((row) => row.version),
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;

    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(migration.sql);
      db.prepare(
        "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
      ).run(migration.version, migration.name, nowIso());
      db.exec("COMMIT");
      console.log(
        `[db] applied migration ${migration.version} - ${migration.name}`,
      );
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}
