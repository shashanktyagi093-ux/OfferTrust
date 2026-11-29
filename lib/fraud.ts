import { randomUUID } from "node:crypto";

import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import { nowIso } from "./time";
import type { SessionUser } from "./types";

export type FraudCategory =
  | "FAKE_LETTER"
  | "TAMPERED_COMPENSATION"
  | "IMPERSONATION"
  | "FEE_DEMAND"
  | "OTHER";

export type FraudStatus =
  | "OPEN"
  | "UNDER_REVIEW"
  | "CONFIRMED_BLACKLISTED"
  | "DISMISSED"
  | "APPEALED"
  | "APPEAL_RESOLVED";

export interface FraudReportRow {
  id: string;
  reporter_user_id: string;
  reporter_name: string;
  reporter_email: string;
  subject_type: "ORGANIZATION" | "USER" | "SUBMISSION";
  subject_org_id: string | null;
  subject_user_id: string | null;
  submission_id: string | null;
  subject_label: string;
  category: FraudCategory;
  evidence_text: string;
  status: FraudStatus;
  admin_decision_reason: string | null;
  decided_by_user_id: string | null;
  decided_at: string | null;
  appeal_text: string | null;
  appealed_at: string | null;
  appeal_resolution_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface BlacklistRow {
  id: string;
  subject_type: "ORGANIZATION" | "USER";
  subject_org_id: string | null;
  subject_user_id: string | null;
  subject_label: string;
  report_id: string;
  reason: string;
  status: "ACTIVE" | "LIFTED";
  created_by_name: string;
  lifted_at: string | null;
  created_at: string;
}

const VALID_CATEGORIES = new Set<string>([
  "FAKE_LETTER",
  "TAMPERED_COMPENSATION",
  "IMPERSONATION",
  "FEE_DEMAND",
  "OTHER",
]);

export function submitFraudReport(
  actor: SessionUser,
  input: {
    subjectLabel: string;
    category: string;
    evidenceText: string;
    subjectEmail?: string | null;
    subjectOrgId?: string | null;
  },
):
  | { ok: true; reportId: string }
  | { ok: false; code: string; message: string } {
  if (
    actor.platform_role !== "CANDIDATE" &&
    actor.platform_role !== "HR" &&
    actor.platform_role !== "COORDINATOR"
  ) {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only candidates, hiring-team members, and coordinators can submit reports.",
    };
  }

  const subjectLabel = input.subjectLabel.trim();
  if (subjectLabel.length < 2 || subjectLabel.length > 140) {
    return {
      ok: false,
      code: "INVALID_SUBJECT",
      message: "Enter the company, person, or offer reference being reported.",
    };
  }

  if (!VALID_CATEGORIES.has(input.category)) {
    return {
      ok: false,
      code: "INVALID_CATEGORY",
      message: "Choose a valid fraud category.",
    };
  }

  const evidenceText = input.evidenceText.trim();
  if (evidenceText.length < 10 || evidenceText.length > 2000) {
    return {
      ok: false,
      code: "INVALID_EVIDENCE",
      message: "Describe the evidence in at least 10 characters.",
    };
  }

  const db = getDb();
  let subjectUserId: string | null = null;
  let subjectOrgId: string | null = null;
  let subjectType: FraudReportRow["subject_type"] = "ORGANIZATION";

  if (input.subjectEmail && input.subjectEmail.trim()) {
    const u = db
      .prepare("SELECT id FROM users WHERE lower(email) = ?")
      .get(input.subjectEmail.trim().toLowerCase()) as { id: string } | undefined;
    if (u) {
      subjectUserId = u.id;
      subjectType = "USER";
    }
  }

  if (!subjectUserId && input.subjectOrgId && input.subjectOrgId.trim()) {
    const org = db
      .prepare("SELECT id FROM organizations WHERE id = ?")
      .get(input.subjectOrgId.trim()) as { id: string } | undefined;
    if (org) {
      subjectOrgId = org.id;
      subjectType = "ORGANIZATION";
    }
  }

  const reportId = `rep-${randomUUID()}`;
  const now = nowIso();

  transaction(db, () => {
    db.prepare(
      `INSERT INTO fraud_reports
         (id, reporter_user_id, subject_type, subject_org_id, subject_user_id,
          submission_id, subject_label, category, evidence_text, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, 'OPEN', ?, ?)`,
    ).run(
      reportId,
      actor.id,
      subjectType,
      subjectOrgId,
      subjectUserId,
      subjectLabel,
      input.category,
      evidenceText,
      now,
      now,
    );

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "FRAUD_REPORT_SUBMITTED",
      entityType: "fraud_report",
      entityId: reportId,
      payload: {
        subjectLabel,
        category: input.category,
        subjectType,
      },
    });

    const admins = db
      .prepare("SELECT id FROM users WHERE platform_role = 'ADMIN'")
      .all() as Array<{ id: string }>;
    for (const admin of admins) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
         VALUES (?, ?, 'FRAUD_REPORT', ?, ?, '/admin', ?)`,
      ).run(
        `notif-${randomUUID()}`,
        admin.id,
        `New fraud report: ${subjectLabel}`,
        `${actor.name} reported ${subjectLabel} (${input.category}).`,
        now,
      );
    }
  });

  return { ok: true, reportId };
}

export function listFraudReportsForReporter(userId: string): FraudReportRow[] {
  const rows = getDb()
    .prepare(
      `SELECT r.*, u.name AS reporter_name, u.email AS reporter_email
         FROM fraud_reports r
         JOIN users u ON u.id = r.reporter_user_id
        WHERE r.reporter_user_id = ?
        ORDER BY r.created_at DESC`,
    )
    .all(userId) as unknown as FraudReportRow[];

  return rows.map((row) => ({ ...row }));
}

export function listFraudReportsForAdmin(): FraudReportRow[] {
  const rows = getDb()
    .prepare(
      `SELECT r.*, u.name AS reporter_name, u.email AS reporter_email
         FROM fraud_reports r
         JOIN users u ON u.id = r.reporter_user_id
        ORDER BY r.created_at DESC`,
    )
    .all() as unknown as FraudReportRow[];

  return rows.map((row) => ({ ...row }));
}

export function listBlacklistEntries(): BlacklistRow[] {
  const rows = getDb()
    .prepare(
      `SELECT b.id, b.subject_type, b.subject_org_id, b.subject_user_id,
              b.subject_label, b.report_id, b.reason, b.status,
              u.name AS created_by_name, b.lifted_at, b.created_at
         FROM blacklist_entries b
         JOIN users u ON u.id = b.created_by_user_id
        ORDER BY b.created_at DESC`,
    )
    .all() as unknown as BlacklistRow[];

  return rows.map((row) => ({ ...row }));
}

export function decideFraudReport(
  actor: SessionUser,
  input: {
    reportId: string;
    decision: "UNDER_REVIEW" | "CONFIRMED_BLACKLISTED" | "DISMISSED";
    reason: string;
  },
): { ok: true } | { ok: false; code: string; message: string } {
  if (actor.platform_role !== "ADMIN") {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only platform admins can decide fraud reports.",
    };
  }

  if (
    !["UNDER_REVIEW", "CONFIRMED_BLACKLISTED", "DISMISSED"].includes(
      input.decision,
    )
  ) {
    return {
      ok: false,
      code: "INVALID_DECISION",
      message: "Choose Under review, Confirm & blacklist, or Dismiss.",
    };
  }

  const reason = input.reason.trim();
  if (reason.length < 10) {
    return {
      ok: false,
      code: "INVALID_REASON",
      message: "Provide a written investigation reason (at least 10 characters).",
    };
  }

  const db = getDb();
  const report = db
    .prepare("SELECT * FROM fraud_reports WHERE id = ?")
    .get(input.reportId) as FraudReportRow | undefined;
  if (!report) {
    return { ok: false, code: "NOT_FOUND", message: "Fraud report not found." };
  }

  const now = nowIso();
  transaction(db, () => {
    db.prepare(
      `UPDATE fraud_reports
          SET status = ?,
              admin_decision_reason = ?,
              decided_by_user_id = ?,
              decided_at = ?,
              updated_at = ?
        WHERE id = ?`,
    ).run(input.decision, reason, actor.id, now, now, report.id);

    if (input.decision === "CONFIRMED_BLACKLISTED") {
      const blType = report.subject_type === "USER" ? "USER" : "ORGANIZATION";
      db.prepare(
        `INSERT INTO blacklist_entries
           (id, subject_type, subject_org_id, subject_user_id, subject_label, report_id, reason, status, created_by_user_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`,
      ).run(
        `bl-${randomUUID()}`,
        blType,
        report.subject_org_id,
        report.subject_user_id,
        report.subject_label,
        report.id,
        reason,
        actor.id,
        now,
      );
    }

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: `FRAUD_${input.decision}`,
      entityType: "fraud_report",
      entityId: report.id,
      payload: {
        decision: input.decision,
        reason,
        subjectLabel: report.subject_label,
      },
    });

    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
       VALUES (?, ?, 'FRAUD_DECISION', ?, ?, ?, ?)`,
    ).run(
      `notif-${randomUUID()}`,
      report.reporter_user_id,
      `Fraud report updated: ${input.decision}`,
      `Admin marked your report on ${report.subject_label} as ${input.decision}: ${reason}`,
      "/app",
      now,
    );
  });

  return { ok: true };
}

export function submitFraudAppeal(
  actor: SessionUser,
  input: { reportId: string; appealText: string },
): { ok: true } | { ok: false; code: string; message: string } {
  const appealText = input.appealText.trim();
  if (appealText.length < 10 || appealText.length > 2000) {
    return {
      ok: false,
      code: "INVALID_APPEAL",
      message: "Provide an appeal explanation of at least 10 characters.",
    };
  }

  const db = getDb();
  const report = db
    .prepare("SELECT * FROM fraud_reports WHERE id = ?")
    .get(input.reportId) as FraudReportRow | undefined;
  if (!report) {
    return { ok: false, code: "NOT_FOUND", message: "Fraud report not found." };
  }

  const isReporter = report.reporter_user_id === actor.id;
  const isSubjectUser = report.subject_user_id === actor.id;
  const isSubjectOrgHr =
    Boolean(report.subject_org_id) &&
    actor.memberships.some((m) => m.org_id === report.subject_org_id);

  if (!isReporter && !isSubjectUser && !isSubjectOrgHr) {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "You are not authorized to appeal this report.",
    };
  }

  if (
    report.status !== "CONFIRMED_BLACKLISTED" &&
    report.status !== "DISMISSED"
  ) {
    return {
      ok: false,
      code: "INVALID_STATE",
      message: "Only decided reports can be appealed.",
    };
  }

  const now = nowIso();
  transaction(db, () => {
    db.prepare(
      `UPDATE fraud_reports
          SET status = 'APPEALED',
              appeal_text = ?,
              appealed_at = ?,
              updated_at = ?
        WHERE id = ?`,
    ).run(appealText, now, now, report.id);

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "FRAUD_APPEAL_SUBMITTED",
      entityType: "fraud_report",
      entityId: report.id,
      payload: { appealText },
    });

    const admins = db
      .prepare("SELECT id FROM users WHERE platform_role = 'ADMIN'")
      .all() as Array<{ id: string }>;
    for (const admin of admins) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
         VALUES (?, ?, 'FRAUD_APPEAL', ?, ?, '/admin', ?)`,
      ).run(
        `notif-${randomUUID()}`,
        admin.id,
        `Appeal submitted: ${report.subject_label}`,
        `${actor.name} appealed decision on ${report.subject_label}.`,
        now,
      );
    }
  });

  return { ok: true };
}

export function resolveFraudAppeal(
  actor: SessionUser,
  input: {
    reportId: string;
    outcome: "LIFT_BLACKLIST" | "UPHOLD";
    resolutionReason: string;
  },
): { ok: true } | { ok: false; code: string; message: string } {
  if (actor.platform_role !== "ADMIN") {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only platform admins can resolve appeals.",
    };
  }

  const resolutionReason = input.resolutionReason.trim();
  if (resolutionReason.length < 10) {
    return {
      ok: false,
      code: "INVALID_REASON",
      message: "Provide a resolution reason of at least 10 characters.",
    };
  }

  const db = getDb();
  const report = db
    .prepare("SELECT * FROM fraud_reports WHERE id = ?")
    .get(input.reportId) as FraudReportRow | undefined;
  if (!report || report.status !== "APPEALED") {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Appealed report not found.",
    };
  }

  const now = nowIso();
  transaction(db, () => {
    db.prepare(
      `UPDATE fraud_reports
          SET status = 'APPEAL_RESOLVED',
              appeal_resolution_reason = ?,
              updated_at = ?
        WHERE id = ?`,
    ).run(`${input.outcome}: ${resolutionReason}`, now, report.id);

    if (input.outcome === "LIFT_BLACKLIST") {
      db.prepare(
        `UPDATE blacklist_entries
            SET status = 'LIFTED',
                lifted_at = ?
          WHERE report_id = ? AND status = 'ACTIVE'`,
      ).run(now, report.id);
    }

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "FRAUD_APPEAL_RESOLVED",
      entityType: "fraud_report",
      entityId: report.id,
      payload: {
        outcome: input.outcome,
        resolutionReason,
      },
    });

    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
       VALUES (?, ?, 'FRAUD_APPEAL_RESOLVED', ?, ?, '/app', ?)`,
    ).run(
      `notif-${randomUUID()}`,
      report.reporter_user_id,
      `Appeal resolved (${input.outcome}): ${report.subject_label}`,
      resolutionReason,
      now,
    );
  });

  return { ok: true };
}

export interface ActiveBlacklistRow {
  id: string;
  subject_type: string;
  subject_org_id: string | null;
  subject_user_id: string | null;
  subject_label: string;
  report_id: string | null;
  reason: string;
  created_at: string;
  report_status: string | null;
  appeal_text: string | null;
  appeal_resolution_reason: string | null;
}

export function getActiveBlacklistForUser(user: SessionUser): ActiveBlacklistRow[] {
  const db = getDb();
  const orgIds = user.memberships.map((m) => m.org_id);
  const baseQuery = `SELECT b.id, b.subject_type, b.subject_org_id, b.subject_user_id, b.subject_label,
         b.report_id, b.reason, b.created_at,
         r.status AS report_status, r.appeal_text, r.appeal_resolution_reason
    FROM blacklist_entries b
    LEFT JOIN fraud_reports r ON r.id = b.report_id
   WHERE b.status = 'ACTIVE'`;

  if (orgIds.length > 0) {
    const placeholders = orgIds.map(() => "?").join(", ");
    return db
      .prepare(
        `${baseQuery}
           AND (b.subject_user_id = ? OR b.subject_org_id IN (${placeholders}))
         ORDER BY b.created_at DESC`,
      )
      .all(user.id, ...orgIds) as unknown as ActiveBlacklistRow[];
  }

  return db
    .prepare(
      `${baseQuery}
         AND b.subject_user_id = ?
       ORDER BY b.created_at DESC`,
    )
    .all(user.id) as unknown as ActiveBlacklistRow[];
}
