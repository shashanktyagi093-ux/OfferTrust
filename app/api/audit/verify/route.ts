import { NextResponse } from "next/server";

import { verifyAuditChain } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  if (!["HR", "ADMIN", "COORDINATOR"].includes(user.platform_role)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const db = getDb();
  const check = verifyAuditChain(db);
  const recent = db
    .prepare(
      `SELECT seq, action, entity_type, prev_hash, entry_hash, created_at
         FROM audit_events
        ORDER BY seq DESC
        LIMIT 8`,
    )
    .all() as Array<{
    seq: number;
    action: string;
    entity_type: string;
    prev_hash: string;
    entry_hash: string;
    created_at: string;
  }>;

  return NextResponse.json({
    valid: check.valid,
    entries: check.entries,
    brokenAtSeq: check.brokenAtSeq,
    recent: recent.map((row) => ({
      seq: row.seq,
      action: row.action,
      entityType: row.entity_type,
      prevHash: row.prev_hash,
      entryHash: row.entry_hash,
      createdAt: row.created_at,
    })),
  });
}
