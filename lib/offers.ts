import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import { createNotification } from "./notifications";
import {
  computeVersionContentHash,
  findActiveBlacklistEntry,
  isValidIsoDate,
} from "./offer-queries";
import { nowIso } from "./time";
import type { SessionUser } from "./types";

export * from "./offer-queries";
export * from "./org-approvals";
export * from "./offer-lifecycle";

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

function assertAuthorizedIssuer(
  db: DatabaseSync,
  actor: SessionUser,
  orgId: string,
): { ok: true } | { ok: false; code: "NOT_AUTHORIZED" | "ORG_NOT_APPROVED" | "ORG_BLACKLISTED"; message: string } {
  const membership = actor.memberships.find((item) => item.org_id === orgId);
  if (!membership || !membership.is_authorized_issuer) {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only an authorized issuer at this organization can publish an offer.",
    };
  }
  if (membership.approval_status !== "APPROVED") {
    return {
      ok: false,
      code: "ORG_NOT_APPROVED",
      message: "The organization must be approved before it can issue official offers.",
    };
  }
  const activeBlacklist = findActiveBlacklistEntry(db, orgId, actor.id);
  if (activeBlacklist) {
    return {
      ok: false,
      code: "ORG_BLACKLISTED",
      message: `Offer issuance is suspended due to an active blacklist entry: ${activeBlacklist.reason}`,
    };
  }
  return { ok: true };
}

function hasNegativePayComponent(draft: {
  fixedPayPaise: number;
  variablePayPaise: number;
  joiningBonusPaise: number;
  equityValuePaise: number;
}): boolean {
  return (
    draft.fixedPayPaise < 0 ||
    draft.variablePayPaise < 0 ||
    draft.joiningBonusPaise < 0 ||
    draft.equityValuePaise < 0
  );
}

function insertOfferVersion(
  db: DatabaseSync,
  input: {
    versionId: string;
    offerId: string;
    versionNo: number;
    actorUserId: string;
    timestamp: string;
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
    ctcTotalPaise: number;
    joiningDate: string;
    documentId: string | null;
    contentHash: string;
  },
): void {
  db.prepare(
    `INSERT INTO offer_versions
       (id, offer_id, version_no, issued_by_user_id, issued_at, role_title,
        level, location, employment_type, currency, pay_period,
        fixed_pay_paise, variable_pay_paise, joining_bonus_paise,
        equity_value_paise, ctc_total_paise, joining_date, document_id,
        content_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    input.versionId,
    input.offerId,
    input.versionNo,
    input.actorUserId,
    input.timestamp,
    input.roleTitle,
    input.level,
    input.location,
    input.employmentType,
    input.currency,
    input.payPeriod,
    input.fixedPayPaise,
    input.variablePayPaise,
    input.joiningBonusPaise,
    input.equityValuePaise,
    input.ctcTotalPaise,
    input.joiningDate,
    input.documentId,
    input.contentHash,
    input.timestamp,
  );
}

/**
 * Publishes version 1 of a new official offer and links its baseline PDF document.
 */
export function issueOffer(actor: SessionUser, draft: IssueOfferDraft): IssueResult {
  const db = getDb();
  const gate = assertAuthorizedIssuer(db, actor, draft.orgId);
  if (!gate.ok) return gate;

  if (!OFFER_REFERENCE_PATTERN.test(draft.reference)) {
    return {
      ok: false,
      code: "INVALID_REFERENCE",
      message: "Use an issuer-scoped reference such as OT-001 (letters, digits, hyphens).",
    };
  }

  const candidate = db
    .prepare("SELECT id, name, email, platform_role FROM users WHERE lower(email) = ?")
    .get(draft.candidateEmail.trim().toLowerCase()) as CandidateRow | undefined;

  if (!candidate || candidate.platform_role !== "CANDIDATE") {
    return {
      ok: false,
      code: "CANDIDATE_NOT_FOUND",
      message: "No candidate account matches that email.",
    };
  }

  if (hasNegativePayComponent(draft)) {
    return { ok: false, code: "INVALID_AMOUNT", message: "Pay components cannot be negative." };
  }

  const ctcTotalPaise =
    draft.fixedPayPaise + draft.variablePayPaise + draft.joiningBonusPaise + draft.equityValuePaise;
  if (ctcTotalPaise <= 0) {
    return { ok: false, code: "INVALID_AMOUNT", message: "Total CTC must be greater than zero." };
  }

  if (!isValidIsoDate(draft.joiningDate)) {
    return { ok: false, code: "INVALID_DATE", message: "Joining date must be a real calendar date." };
  }

  if (db.prepare("SELECT id FROM offers WHERE org_id = ? AND reference = ?").get(draft.orgId, draft.reference)) {
    return {
      ok: false,
      code: "REFERENCE_EXISTS",
      message: `Reference ${draft.reference} already exists for this organization.`,
    };
  }

  const document = (
    draft.documentId
      ? db.prepare("SELECT * FROM documents WHERE id = ?").get(draft.documentId)
      : db
          .prepare(
            `SELECT * FROM documents
              WHERE owner_user_id = ? AND org_id = ? AND offer_id IS NULL
              ORDER BY created_at ASC LIMIT 1`,
          )
          .get(candidate.id, draft.orgId)
  ) as DocumentCandidateRow | undefined;

  if (
    !document ||
    document.owner_user_id !== candidate.id ||
    document.org_id !== draft.orgId ||
    document.offer_id !== null
  ) {
    return {
      ok: false,
      code: "DOCUMENT_NOT_AVAILABLE",
      message: "No unlinked letter for this candidate and organization is available to attach.",
    };
  }

  const offerId = randomUUID();
  const versionId = randomUUID();
  const createdAt = nowIso();
  const versionNo = 1;
  const contentHash = computeVersionContentHash({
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
  });

  transaction(db, () => {
    db.prepare(
      `INSERT INTO offers
         (id, org_id, candidate_user_id, reference, role_title, status,
          current_version_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'OFFERED', NULL, ?, ?)`,
    ).run(offerId, draft.orgId, candidate.id, draft.reference, draft.roleTitle, createdAt, createdAt);

    insertOfferVersion(db, {
      versionId,
      offerId,
      versionNo,
      actorUserId: actor.id,
      timestamp: createdAt,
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
      documentId: document.id,
      contentHash,
    });

    db.prepare("UPDATE offers SET current_version_id = ?, updated_at = ? WHERE id = ?").run(
      versionId,
      createdAt,
      offerId,
    );
    db.prepare("UPDATE documents SET offer_id = ? WHERE id = ?").run(offerId, document.id);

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

    createNotification(db, candidate.id, {
      type: "OFFER_ISSUED",
      title: `${draft.reference} was issued to you`,
      body: `A ${draft.currency} offer for ${draft.roleTitle} is now on your record.`,
      link: `/app/offers/${offerId}`,
      createdAt,
    });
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

/**
 * Publishes an append-only revision (v2, v3, ...) for an existing official offer.
 */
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

  const gate = assertAuthorizedIssuer(db, actor, offer.org_id);
  if (!gate.ok) return gate;

  if (hasNegativePayComponent(draft)) {
    return { ok: false, code: "INVALID_AMOUNT", message: "Compensation amounts cannot be negative." };
  }

  if (!isValidIsoDate(draft.joiningDate)) {
    return { ok: false, code: "INVALID_DATE", message: "Enter a valid joining date (YYYY-MM-DD)." };
  }

  const maxRow = db
    .prepare("SELECT COALESCE(MAX(version_no), 0) AS max_no FROM offer_versions WHERE offer_id = ?")
    .get(offer.id) as { max_no: number };
  const nextVersionNo = maxRow.max_no + 1;

  const prevVersion = offer.current_version_id
    ? (db
        .prepare("SELECT document_id FROM offer_versions WHERE id = ?")
        .get(offer.current_version_id) as { document_id: string | null } | undefined)
    : undefined;
  const documentId = prevVersion?.document_id ?? null;
  const docSha = documentId
    ? ((db.prepare("SELECT sha256 FROM documents WHERE id = ?").get(documentId) as { sha256: string } | undefined)
        ?.sha256 ?? "")
    : "";

  const ctcTotalPaise =
    draft.fixedPayPaise + draft.variablePayPaise + draft.joiningBonusPaise;
  const now = nowIso();
  const versionId = `ver-${randomUUID()}`;
  const contentHash = computeVersionContentHash({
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
  });

  transaction(db, () => {
    insertOfferVersion(db, {
      versionId,
      offerId: offer.id,
      versionNo: nextVersionNo,
      actorUserId: actor.id,
      timestamp: now,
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
      documentId,
      contentHash,
    });

    db.prepare("UPDATE offers SET current_version_id = ?, role_title = ?, updated_at = ? WHERE id = ?").run(
      versionId,
      draft.roleTitle,
      now,
      offer.id,
    );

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

    createNotification(db, offer.candidate_user_id, {
      type: "OFFER_REVISION",
      title: `${offer.reference} revised to v${nextVersionNo}`,
      body: `${offer.org_name} published v${nextVersionNo} for ${offer.reference} (joining ${draft.joiningDate}).`,
      link: `/app/offers/${offer.id}`,
      createdAt: now,
    });
  });

  return { ok: true, versionId, versionNo: nextVersionNo, ctcTotalPaise };
}
