import { randomUUID } from "node:crypto";

import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import { notifyOrgMembers } from "./notifications";
import { nowIso } from "./time";
import type { SessionUser } from "./types";

export type OrgDecision = "APPROVED" | "SUSPENDED";

export interface ApprovalResult {
  ok: boolean;
  code?: "ORG_NOT_FOUND" | "UNCHANGED" | "INVALID_REASON";
  message?: string;
  status?: string;
}

/**
 * Records an admin approval or suspension decision for an employer organization.
 */
export function decideOrganization(
  actor: SessionUser,
  orgId: string,
  decision: OrgDecision,
  reason: string,
): ApprovalResult {
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 10) {
    return {
      ok: false,
      code: "INVALID_REASON",
      message: "Record a reason of at least 10 characters.",
    };
  }

  const db = getDb();
  const org = db
    .prepare("SELECT id, name, approval_status FROM organizations WHERE id = ?")
    .get(orgId) as
    | { id: string; name: string; approval_status: string }
    | undefined;

  if (!org) {
    return { ok: false, code: "ORG_NOT_FOUND", message: "Organization not found." };
  }

  if (org.approval_status === decision) {
    return {
      ok: false,
      code: "UNCHANGED",
      message: `${org.name} is already ${decision.toLowerCase()}.`,
    };
  }

  const createdAt = nowIso();

  transaction(db, () => {
    db.prepare("UPDATE organizations SET approval_status = ? WHERE id = ?").run(
      decision,
      orgId,
    );

    db.prepare(
      `INSERT INTO org_approvals (id, org_id, decided_by_user_id, decision, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(randomUUID(), orgId, actor.id, decision, trimmedReason, createdAt);

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action:
        decision === "APPROVED"
          ? "ORGANIZATION_APPROVED"
          : "ORGANIZATION_SUSPENDED",
      entityType: "organization",
      entityId: orgId,
      payload: {
        previousStatus: org.approval_status,
        newStatus: decision,
        reason: trimmedReason,
      },
    });

    notifyOrgMembers(db, orgId, {
      type: "ORG_DECISION",
      title: `${org.name} is now ${decision.toLowerCase()}`,
      body: trimmedReason,
      link: "/hr",
      createdAt,
    });
  });

  return { ok: true, status: decision };
}
