import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import { nowIso } from "./time";
import type { OfferStatus, SessionUser } from "./types";

export const OFFER_REFERENCE_PATTERN = /^[A-Z0-9]{2,12}(?:-[A-Z0-9]{1,12})*$/;

export interface IssueOfferDraft {
  orgId: string;
  reference: string;
  candidateEmail: string;
  roleTitle: string;
  level: string | null;
  location: string | null;
  employmentType: string;
  currency: string;
  payPeriod: string;
  fixedPayPaise: number;
  variablePayPaise: number;
  joiningBonusPaise: number;
  equityValuePaise: number;
  joiningDate: string;
  documentId: string | null;
}

export type IssueFailureCode =
  | "NOT_AUTHORIZED"
  | "ORG_NOT_APPROVED"
  | "ORG_BLACKLISTED"
  | "CANDIDATE_NOT_FOUND"
  | "REFERENCE_EXISTS"
  | "INVALID_REFERENCE"
  | "INVALID_AMOUNT"
  | "INVALID_DATE"
  | "DOCUMENT_NOT_AVAILABLE";

export interface IssueFailure {
  ok: false;
  code: IssueFailureCode;
  message: string;
}

export interface IssueSuccess {
  ok: true;
  offerId: string;
  versionId: string;
  reference: string;
  versionNo: number;
  ctcTotalPaise: number;
  candidateName: string;
}

export type IssueResult = IssueSuccess | IssueFailure;

interface CandidateRow {
  id: string;
  name: string;
  email: string;
  platform_role: string;
}

interface DocumentCandidateRow {
  id: string;
  owner_user_id: string;
  org_id: string | null;
  offer_id: string | null;
  sha256: string;
}

function fail(code: IssueFailureCode, message: string): IssueFailure {
  return { ok: false, code, message };
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Publishes version 1 of a new offer. In Phase 5 this same path gains revisions:
 * a new immutable version row plus a single current-version pointer.
 */
export function issueOffer(actor: SessionUser, draft: IssueOfferDraft): IssueResult {
  const db = getDb();
  const membership = actor.memberships.find((item) => item.org_id === draft.orgId);

  if (!membership || !membership.is_authorized_issuer) {
    return fail(
      "NOT_AUTHORIZED",
      "Only an authorized issuer at this organization can publish an offer.",
    );
  }

  if (membership.approval_status !== "APPROVED") {
    return fail(
      "ORG_NOT_APPROVED",
      "The organization must be approved before it can issue official offers.",
    );
  }

  const activeBlacklist = db
    .prepare(
      `SELECT id, reason FROM blacklist_entries
        WHERE status = 'ACTIVE' AND (subject_org_id = ? OR subject_user_id = ?)
        LIMIT 1`,
    )
    .get(draft.orgId, actor.id) as { id: string; reason: string } | undefined;

  if (activeBlacklist) {
    return fail(
      "ORG_BLACKLISTED",
      `Offer issuance is suspended due to an active blacklist entry: ${activeBlacklist.reason}`,
    );
  }

  if (!OFFER_REFERENCE_PATTERN.test(draft.reference)) {
    return fail(
      "INVALID_REFERENCE",
      "Use an issuer-scoped reference such as OT-001 (letters, digits, hyphens).",
    );
  }

  const candidate = db
    .prepare(
      "SELECT id, name, email, platform_role FROM users WHERE lower(email) = ?",
    )
    .get(draft.candidateEmail.trim().toLowerCase()) as CandidateRow | undefined;

  if (!candidate || candidate.platform_role !== "CANDIDATE") {
    return fail(
      "CANDIDATE_NOT_FOUND",
      "No candidate account matches that email.",
    );
  }

  if (
    draft.fixedPayPaise < 0 ||
    draft.variablePayPaise < 0 ||
    draft.joiningBonusPaise < 0 ||
    draft.equityValuePaise < 0
  ) {
    return fail("INVALID_AMOUNT", "Pay components cannot be negative.");
  }

  const ctcTotalPaise =
    draft.fixedPayPaise +
    draft.variablePayPaise +
    draft.joiningBonusPaise +
    draft.equityValuePaise;

  if (ctcTotalPaise <= 0) {
    return fail("INVALID_AMOUNT", "Total CTC must be greater than zero.");
  }

  if (!isValidIsoDate(draft.joiningDate)) {
    return fail("INVALID_DATE", "Joining date must be a real calendar date.");
  }

  const duplicate = db
    .prepare("SELECT id FROM offers WHERE org_id = ? AND reference = ?")
    .get(draft.orgId, draft.reference);
  if (duplicate) {
    return fail(
      "REFERENCE_EXISTS",
      `Reference ${draft.reference} already exists for this organization.`,
    );
  }

  let document: DocumentCandidateRow | undefined;
  if (draft.documentId) {
    document = db
      .prepare("SELECT * FROM documents WHERE id = ?")
      .get(draft.documentId) as DocumentCandidateRow | undefined;
  } else {
    document = db
      .prepare(
        `SELECT * FROM documents
          WHERE owner_user_id = ? AND org_id = ? AND offer_id IS NULL
          ORDER BY created_at ASC LIMIT 1`,
      )
      .get(candidate.id, draft.orgId) as DocumentCandidateRow | undefined;
  }

  if (
    !document ||
    document.owner_user_id !== candidate.id ||
    document.org_id !== draft.orgId ||
    document.offer_id !== null
  ) {
    return fail(
      "DOCUMENT_NOT_AVAILABLE",
      "No unlinked letter for this candidate and organization is available to attach.",
    );
  }

  const offerId = randomUUID();
  const versionId = randomUUID();
  const createdAt = nowIso();
  const versionNo = 1;

  const contentHash = createHash("sha256")
    .update(
      JSON.stringify({
        orgId: draft.orgId,
        reference: draft.reference,
        candidateId: candidate.id,
        versionNo,
        roleTitle: draft.roleTitle,
        level: draft.level,
        location: draft.location,
        employmentType: draft.employmentType,
        currency: draft.currency,
        payPeriod: draft.payPeriod,
        fixedPayPaise: draft.fixedPayPaise,
        variablePayPaise: draft.variablePayPaise,
        joiningBonusPaise: draft.joiningBonusPaise,
        equityValuePaise: draft.equityValuePaise,
        ctcTotalPaise,
        joiningDate: draft.joiningDate,
        documentSha256: document.sha256,
      }),
    )
    .digest("hex");

  transaction(db, () => {
    db.prepare(
      `INSERT INTO offers
         (id, org_id, candidate_user_id, reference, role_title, status,
          current_version_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'OFFERED', NULL, ?, ?)`,
    ).run(
      offerId,
      draft.orgId,
      candidate.id,
      draft.reference,
      draft.roleTitle,
      createdAt,
      createdAt,
    );

    db.prepare(
      `INSERT INTO offer_versions
         (id, offer_id, version_no, issued_by_user_id, issued_at, role_title,
          level, location, employment_type, currency, pay_period,
          fixed_pay_paise, variable_pay_paise, joining_bonus_paise,
          equity_value_paise, ctc_total_paise, joining_date, document_id,
          content_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      versionId,
      offerId,
      versionNo,
      actor.id,
      createdAt,
      draft.roleTitle,
      draft.level,
      draft.location,
      draft.employmentType,
      draft.currency,
      draft.payPeriod,
      draft.fixedPayPaise,
      draft.variablePayPaise,
      draft.joiningBonusPaise,
      draft.equityValuePaise,
      ctcTotalPaise,
      draft.joiningDate,
      document.id,
      contentHash,
      createdAt,
    );

    db.prepare(
      "UPDATE offers SET current_version_id = ?, updated_at = ? WHERE id = ?",
    ).run(versionId, createdAt, offerId);

    db.prepare("UPDATE documents SET offer_id = ? WHERE id = ?").run(
      offerId,
      document.id,
    );

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "OFFER_VERSION_PUBLISHED",
      entityType: "offer",
      entityId: offerId,
      payload: {
        reference: draft.reference,
        versionNo,
        candidateId: candidate.id,
        candidateEmail: candidate.email,
        orgId: draft.orgId,
        ctcTotalPaise,
        fixedPayPaise: draft.fixedPayPaise,
        variablePayPaise: draft.variablePayPaise,
        joiningDate: draft.joiningDate,
        documentId: document.id,
        contentHash,
      },
    });

    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, read_at, created_at)
       VALUES (?, ?, 'OFFER_ISSUED', ?, ?, ?, NULL, ?)`,
    ).run(
      randomUUID(),
      candidate.id,
      `${draft.reference} was issued to you`,
      `A ${draft.currency} offer for ${draft.roleTitle} is now on your record.`,
      `/app/offers/${offerId}`,
      createdAt,
    );
  });

  return {
    ok: true,
    offerId,
    versionId,
    reference: draft.reference,
    versionNo,
    ctcTotalPaise,
    candidateName: candidate.name,
  };
}

export type OrgDecision = "APPROVED" | "SUSPENDED";

export interface ApprovalResult {
  ok: boolean;
  code?: "ORG_NOT_FOUND" | "UNCHANGED" | "INVALID_REASON";
  message?: string;
  status?: string;
}

export function decideOrganization(
  actor: SessionUser,
  orgId: string,
  decision: OrgDecision,
  reason: string,
): ApprovalResult {
  if (reason.trim().length < 10) {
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
    ).run(randomUUID(), orgId, actor.id, decision, reason.trim(), createdAt);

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
        reason: reason.trim(),
      },
    });

    const members = db
      .prepare("SELECT user_id FROM memberships WHERE org_id = ?")
      .all(orgId) as Array<{ user_id: string }>;

    const insertNotification = db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, read_at, created_at)
       VALUES (?, ?, 'ORG_DECISION', ?, ?, '/hr', NULL, ?)`,
    );

    for (const member of members) {
      insertNotification.run(
        randomUUID(),
        member.user_id,
        `${org.name} is now ${decision.toLowerCase()}`,
        reason.trim(),
        createdAt,
      );
    }
  });

  return { ok: true, status: decision };
}

export interface OfferVersionView {
  id: string;
  version_no: number;
  issued_at: string;
  issued_by_name: string;
  role_title: string;
  level: string | null;
  location: string | null;
  employment_type: string;
  currency: string;
  pay_period: string;
  fixed_pay_paise: number;
  variable_pay_paise: number;
  joining_bonus_paise: number;
  equity_value_paise: number;
  ctc_total_paise: number;
  joining_date: string;
  document_id: string | null;
  content_hash: string;
}

export interface OfferDetail {
  id: string;
  reference: string;
  status: string;
  candidate_response: string;
  accepted_version_id: string | null;
  accepted_version_no: number | null;
  response_updated_at: string | null;
  created_at: string;
  org_id: string;
  org_name: string;
  org_slug: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  current_version_id: string | null;
  versions: OfferVersionView[];
  document: {
    id: string;
    filename: string;
    sha256: string;
    byte_size: number;
  } | null;
}

export function getOfferDetail(offerId: string): OfferDetail | null {
  const db = getDb();
  const offer = db
    .prepare(
      `SELECT o.id, o.reference, o.status, o.candidate_response,
              o.accepted_version_id, o.response_updated_at,
              o.created_at, o.org_id, o.candidate_user_id, o.current_version_id,
              org.name AS org_name, org.slug AS org_slug,
              u.name AS candidate_name, u.email AS candidate_email
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
         JOIN users u ON u.id = o.candidate_user_id
        WHERE o.id = ?`,
    )
    .get(offerId) as
    | {
        id: string;
        reference: string;
        status: string;
        candidate_response: string;
        accepted_version_id: string | null;
        response_updated_at: string | null;
        created_at: string;
        org_id: string;
        candidate_user_id: string;
        current_version_id: string | null;
        org_name: string;
        org_slug: string;
        candidate_name: string;
        candidate_email: string;
      }
    | undefined;

  if (!offer) return null;

  const versions = db
    .prepare(
      `SELECT v.id, v.version_no, v.issued_at, u.name AS issued_by_name,
              v.role_title, v.level, v.location, v.employment_type, v.currency,
              v.pay_period, v.fixed_pay_paise, v.variable_pay_paise,
              v.joining_bonus_paise, v.equity_value_paise, v.ctc_total_paise,
              v.joining_date, v.document_id, v.content_hash
         FROM offer_versions v
         JOIN users u ON u.id = v.issued_by_user_id
        WHERE v.offer_id = ?
        ORDER BY v.version_no ASC`,
    )
    .all(offerId) as unknown as OfferVersionView[];

  const current = versions.find((version) => version.id === offer.current_version_id);
  const document = current?.document_id
    ? (db
        .prepare("SELECT id, filename, sha256, byte_size FROM documents WHERE id = ?")
        .get(current.document_id) as OfferDetail["document"])
    : null;

  const acceptedVersion = offer.accepted_version_id
    ? versions.find((version) => version.id === offer.accepted_version_id)
    : undefined;

  return {
    id: offer.id,
    reference: offer.reference,
    status: offer.status,
    candidate_response: offer.candidate_response,
    accepted_version_id: offer.accepted_version_id,
    accepted_version_no: acceptedVersion?.version_no ?? null,
    response_updated_at: offer.response_updated_at,
    created_at: offer.created_at,
    org_id: offer.org_id,
    org_name: offer.org_name,
    org_slug: offer.org_slug,
    candidate_id: offer.candidate_user_id,
    candidate_name: offer.candidate_name,
    candidate_email: offer.candidate_email,
    current_version_id: offer.current_version_id,
    versions: versions.map((version) => ({ ...version })),
    document: document ? { ...document } : null,
  };
}

export interface OrgOfferRow {
  id: string;
  reference: string;
  status: string;
  created_at: string;
  candidate_name: string;
  candidate_email: string;
  version_no: number | null;
  ctc_total_paise: number | null;
  joining_date: string | null;
  version_count: number;
}

export function listOffersForOrg(orgId: string): OrgOfferRow[] {
  const rows = getDb()
    .prepare(
      `SELECT o.id, o.reference, o.status, o.created_at,
              u.name AS candidate_name, u.email AS candidate_email,
              v.version_no, v.ctc_total_paise, v.joining_date,
              (SELECT COUNT(*) FROM offer_versions x WHERE x.offer_id = o.id) AS version_count
         FROM offers o
         JOIN users u ON u.id = o.candidate_user_id
         LEFT JOIN offer_versions v ON v.id = o.current_version_id
        WHERE o.org_id = ?
        ORDER BY o.created_at DESC`,
    )
    .all(orgId) as unknown as OrgOfferRow[];

  return rows.map((row) => ({ ...row }));
}

export function listVersionsForOffer(offerId: string): OfferVersionView[] {
  const detail = getOfferDetail(offerId);
  return detail?.versions ?? [];
}

export function countAuditEntries(db: DatabaseSync): number {
  return (
    db.prepare("SELECT COUNT(*) AS count FROM audit_events").get() as {
      count: number;
    }
  ).count;
}

export type StatusUpdateFailureCode =
  | "NOT_FOUND"
  | "NOT_AUTHORIZED"
  | "INVALID_TRANSITION"
  | "INVALID_VERSION";

export type StatusUpdateResult =
  | { ok: true; status: OfferStatus; acceptedVersionId: string | null }
  | { ok: false; code: StatusUpdateFailureCode; message: string };

export function updateOfferStatus(
  actor: SessionUser,
  input: { offerId: string; nextStatus: OfferStatus; versionId?: string | null },
): StatusUpdateResult {
  const db = getDb();
  const offer = db
    .prepare(
      `SELECT o.id, o.org_id, o.candidate_user_id, o.reference, o.status,
              o.current_version_id, o.accepted_version_id,
              org.name AS org_name, u.name AS candidate_name
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
         JOIN users u ON u.id = o.candidate_user_id
        WHERE o.id = ?`,
    )
    .get(input.offerId) as
    | {
        id: string;
        org_id: string;
        candidate_user_id: string;
        reference: string;
        status: string;
        current_version_id: string | null;
        accepted_version_id: string | null;
        org_name: string;
        candidate_name: string;
      }
    | undefined;

  if (!offer) {
    return { ok: false, code: "NOT_FOUND", message: "Offer not found." };
  }

  const isCandidateOwner =
    actor.platform_role === "CANDIDATE" && offer.candidate_user_id === actor.id;
  const hrMembership = actor.memberships.find(
    (m) =>
      m.org_id === offer.org_id &&
      (m.org_role === "HR" || m.org_role === "ADMIN") &&
      m.approval_status === "APPROVED",
  );
  const isIssuingHr = actor.platform_role === "HR" && Boolean(hrMembership);

  if (!isCandidateOwner && !isIssuingHr) {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "You are not authorized to update this offer's status.",
    };
  }

  const current = offer.status as OfferStatus;
  const next = input.nextStatus;

  if (isCandidateOwner) {
    const allowed =
      (current === "OFFERED" && (next === "ACCEPTED" || next === "DECLINED")) ||
      (current === "ACCEPTED" && next === "WITHDRAWN");
    if (!allowed) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        message: `Candidates cannot move an offer from ${current} to ${next}.`,
      };
    }
  } else if (isIssuingHr) {
    const allowed =
      (current === "OFFERED" && next === "WITHDRAWN") ||
      (current === "ACCEPTED" && next === "JOINED");
    if (!allowed) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        message: `HR cannot move an offer from ${current} to ${next}.`,
      };
    }
  }

  let acceptedVersionId = offer.accepted_version_id;
  let acceptedVersionNo: number | null = null;
  if (next === "ACCEPTED") {
    const targetVersionId = input.versionId?.trim() || offer.current_version_id;
    if (!targetVersionId) {
      return {
        ok: false,
        code: "INVALID_VERSION",
        message: "No published version is available to accept.",
      };
    }
    const ver = db
      .prepare("SELECT id, version_no FROM offer_versions WHERE id = ? AND offer_id = ?")
      .get(targetVersionId, offer.id) as { id: string; version_no: number } | undefined;
    if (!ver) {
      return {
        ok: false,
        code: "INVALID_VERSION",
        message: "That version does not belong to this offer.",
      };
    }
    acceptedVersionId = ver.id;
    acceptedVersionNo = ver.version_no;
  }

  const now = nowIso();
  transaction(db, () => {
    db.prepare(
      `UPDATE offers
          SET status = ?,
              candidate_response = ?,
              accepted_version_id = ?,
              response_updated_at = ?,
              updated_at = ?
        WHERE id = ?`,
    ).run(next, next, acceptedVersionId, now, now, offer.id);

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "OFFER_STATUS_UPDATED",
      entityType: "offer",
      entityId: offer.id,
      payload: {
        reference: offer.reference,
        from: current,
        to: next,
        acceptedVersionId,
        acceptedVersionNo,
      },
    });

    if (isCandidateOwner) {
      const hrMembers = db
        .prepare(
          "SELECT user_id FROM memberships WHERE org_id = ? AND org_role IN ('HR','ADMIN')",
        )
        .all(offer.org_id) as Array<{ user_id: string }>;

      const versionLabel = acceptedVersionNo ? ` (v${acceptedVersionNo})` : "";
      for (const member of hrMembers) {
        db.prepare(
          `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
           VALUES (?, ?, 'OFFER_STATUS', ?, ?, ?, ?)`,
        ).run(
          `notif-${randomUUID()}`,
          member.user_id,
          `${offer.reference} marked ${next}${versionLabel}`,
          `${offer.candidate_name} updated ${offer.reference} to ${next}${versionLabel}.`,
          `/hr/offers/${offer.id}`,
          now,
        );
      }
    } else {
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
         VALUES (?, ?, 'OFFER_STATUS', ?, ?, ?, ?)`,
      ).run(
        `notif-${randomUUID()}`,
        offer.candidate_user_id,
        `${offer.reference} marked ${next}`,
        `${offer.org_name} updated ${offer.reference} to ${next}.`,
        `/app/offers/${offer.id}`,
        now,
      );
    }
  });

  return { ok: true, status: next, acceptedVersionId };
}

export interface ReviseOfferDraft {
  offerId: string;
  roleTitle: string;
  level: string | null;
  location: string | null;
  employmentType: string;
  currency: string;
  payPeriod: string;
  fixedPayPaise: number;
  variablePayPaise: number;
  joiningBonusPaise: number;
  equityValuePaise: number;
  joiningDate: string;
}

export type ReviseOfferResult =
  | { ok: true; versionId: string; versionNo: number; ctcTotalPaise: number }
  | {
      ok: false;
      code:
        | "NOT_FOUND"
        | "NOT_AUTHORIZED"
        | "ORG_NOT_APPROVED"
        | "ORG_BLACKLISTED"
        | "INVALID_AMOUNT"
        | "INVALID_DATE";
      message: string;
    };

export function publishOfferRevision(
  actor: SessionUser,
  draft: ReviseOfferDraft,
): ReviseOfferResult {
  const db = getDb();
  const offer = db
    .prepare(
      `SELECT o.id, o.org_id, o.candidate_user_id, o.reference, o.current_version_id,
              org.name AS org_name
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
        WHERE o.id = ?`,
    )
    .get(draft.offerId) as
    | {
        id: string;
        org_id: string;
        candidate_user_id: string;
        reference: string;
        current_version_id: string | null;
        org_name: string;
      }
    | undefined;

  if (!offer) {
    return { ok: false, code: "NOT_FOUND", message: "Offer not found." };
  }

  const membership = actor.memberships.find((m) => m.org_id === offer.org_id);
  if (!membership || !membership.is_authorized_issuer) {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only an authorized issuer at this organization can publish a revision.",
    };
  }
  if (membership.approval_status !== "APPROVED") {
    return {
      ok: false,
      code: "ORG_NOT_APPROVED",
      message: "Organization must be approved to publish revisions.",
    };
  }

  const activeBlacklist = db
    .prepare(
      `SELECT id, reason FROM blacklist_entries
        WHERE status = 'ACTIVE' AND (subject_org_id = ? OR subject_user_id = ?)
        LIMIT 1`,
    )
    .get(offer.org_id, actor.id) as { id: string; reason: string } | undefined;

  if (activeBlacklist) {
    return {
      ok: false,
      code: "ORG_BLACKLISTED",
      message: `Offer revisions are suspended due to an active blacklist entry: ${activeBlacklist.reason}`,
    };
  }

  if (
    draft.fixedPayPaise < 0 ||
    draft.variablePayPaise < 0 ||
    draft.joiningBonusPaise < 0 ||
    draft.equityValuePaise < 0
  ) {
    return {
      ok: false,
      code: "INVALID_AMOUNT",
      message: "Compensation amounts cannot be negative.",
    };
  }

  if (!isValidIsoDate(draft.joiningDate)) {
    return {
      ok: false,
      code: "INVALID_DATE",
      message: "Enter a valid joining date (YYYY-MM-DD).",
    };
  }

  const maxRow = db
    .prepare(
      "SELECT COALESCE(MAX(version_no), 0) AS max_no FROM offer_versions WHERE offer_id = ?",
    )
    .get(offer.id) as { max_no: number };
  const nextVersionNo = maxRow.max_no + 1;

  const prevVersion = offer.current_version_id
    ? (db
        .prepare("SELECT document_id FROM offer_versions WHERE id = ?")
        .get(offer.current_version_id) as { document_id: string | null } | undefined)
    : undefined;
  const documentId = prevVersion?.document_id ?? null;
  let docSha = "";
  if (documentId) {
    const doc = db
      .prepare("SELECT sha256 FROM documents WHERE id = ?")
      .get(documentId) as { sha256: string } | undefined;
    docSha = doc?.sha256 ?? "";
  }

  const ctcTotalPaise =
    draft.fixedPayPaise + draft.variablePayPaise + draft.joiningBonusPaise;
  const now = nowIso();
  const versionId = `ver-${randomUUID()}`;
  const contentHash = createHash("sha256")
    .update(
      JSON.stringify({
        offerId: offer.id,
        versionNo: nextVersionNo,
        roleTitle: draft.roleTitle,
        level: draft.level,
        location: draft.location,
        employmentType: draft.employmentType,
        currency: draft.currency,
        payPeriod: draft.payPeriod,
        fixedPayPaise: draft.fixedPayPaise,
        variablePayPaise: draft.variablePayPaise,
        joiningBonusPaise: draft.joiningBonusPaise,
        equityValuePaise: draft.equityValuePaise,
        ctcTotalPaise,
        joiningDate: draft.joiningDate,
        documentSha256: docSha,
      }),
    )
    .digest("hex");

  transaction(db, () => {
    db.prepare(
      `INSERT INTO offer_versions
         (id, offer_id, version_no, issued_by_user_id, issued_at,
          role_title, level, location, employment_type, currency, pay_period,
          fixed_pay_paise, variable_pay_paise, joining_bonus_paise, equity_value_paise,
          ctc_total_paise, joining_date, document_id, content_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      versionId,
      offer.id,
      nextVersionNo,
      actor.id,
      now,
      draft.roleTitle,
      draft.level,
      draft.location,
      draft.employmentType,
      draft.currency,
      draft.payPeriod,
      draft.fixedPayPaise,
      draft.variablePayPaise,
      draft.joiningBonusPaise,
      draft.equityValuePaise,
      ctcTotalPaise,
      draft.joiningDate,
      documentId,
      contentHash,
      now,
    );

    db.prepare(
      `UPDATE offers
          SET current_version_id = ?,
              role_title = ?,
              updated_at = ?
        WHERE id = ?`,
    ).run(versionId, draft.roleTitle, now, offer.id);

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "OFFER_REVISION_PUBLISHED",
      entityType: "offer",
      entityId: offer.id,
      payload: {
        reference: offer.reference,
        versionNo: nextVersionNo,
        versionId,
        joiningDate: draft.joiningDate,
        ctcTotalPaise,
      },
    });

    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
       VALUES (?, ?, 'OFFER_REVISION', ?, ?, ?, ?)`,
    ).run(
      `notif-${randomUUID()}`,
      offer.candidate_user_id,
      `${offer.reference} revised to v${nextVersionNo}`,
      `${offer.org_name} published v${nextVersionNo} for ${offer.reference} (joining ${draft.joiningDate}).`,
      `/app/offers/${offer.id}`,
      now,
    );
  });

  return { ok: true, versionId, versionNo: nextVersionNo, ctcTotalPaise };
}
