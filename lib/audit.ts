import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { nowIso } from "./time";

export const GENESIS_HASH = "0".repeat(64);

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export interface AuditInput {
  actorUserId: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  payload: Record<string, unknown>;
}

export interface AuditEntry {
  seq: number;
  id: string;
  actor_user_id: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  payload_json: string;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

/**
 * Appends one tamper-evident entry. Each row hashes the previous row's hash
 * together with its own canonical fields, so editing or removing a row breaks
 * every subsequent link.
 */
export function appendAudit(db: DatabaseSync, input: AuditInput): AuditEntry {
  const previous = db
    .prepare("SELECT entry_hash FROM audit_events ORDER BY seq DESC LIMIT 1")
    .get() as { entry_hash: string } | undefined;

  const prevHash = previous?.entry_hash ?? GENESIS_HASH;
  const createdAt = nowIso();
  const payloadJson = JSON.stringify(input.payload);
  const entryHash = sha256(
    [
      prevHash,
      input.action,
      input.entityType,
      input.entityId,
      input.actorUserId ?? "",
      input.actorRole,
      payloadJson,
      createdAt,
    ].join("|"),
  );

  const entry: AuditEntry = {
    seq: 0,
    id: randomUUID(),
    actor_user_id: input.actorUserId,
    actor_role: input.actorRole,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
    payload_json: payloadJson,
    prev_hash: prevHash,
    entry_hash: entryHash,
    created_at: createdAt,
  };

  const result = db
    .prepare(
      `INSERT INTO audit_events
         (id, actor_user_id, actor_role, action, entity_type, entity_id,
          payload_json, prev_hash, entry_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      entry.id,
      entry.actor_user_id,
      entry.actor_role,
      entry.action,
      entry.entity_type,
      entry.entity_id,
      entry.payload_json,
      entry.prev_hash,
      entry.entry_hash,
      entry.created_at,
    );

  entry.seq = Number(result.lastInsertRowid);
  return entry;
}

export interface ChainCheck {
  valid: boolean;
  entries: number;
  brokenAtSeq: number | null;
}

/** Recomputes the whole chain. Used by the Phase 5 audit screen. */
export function verifyAuditChain(db: DatabaseSync): ChainCheck {
  const rows = db
    .prepare("SELECT * FROM audit_events ORDER BY seq ASC")
    .all() as unknown as AuditEntry[];

  let prevHash = GENESIS_HASH;
  for (const row of rows) {
    if (row.prev_hash !== prevHash) {
      return { valid: false, entries: rows.length, brokenAtSeq: row.seq };
    }

    const expected = sha256(
      [
        prevHash,
        row.action,
        row.entity_type,
        row.entity_id,
        row.actor_user_id ?? "",
        row.actor_role,
        row.payload_json,
        row.created_at,
      ].join("|"),
    );

    if (expected !== row.entry_hash) {
      return { valid: false, entries: rows.length, brokenAtSeq: row.seq };
    }
    prevHash = row.entry_hash;
  }

  return { valid: true, entries: rows.length, brokenAtSeq: null };
}

export function listAuditForEntity(
  db: DatabaseSync,
  entityType: string,
  entityId: string,
): AuditEntry[] {
  return db
    .prepare(
      `SELECT * FROM audit_events
        WHERE entity_type = ? AND entity_id = ?
        ORDER BY seq ASC`,
    )
    .all(entityType, entityId) as unknown as AuditEntry[];
}
