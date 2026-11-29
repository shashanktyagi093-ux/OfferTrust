import { randomUUID } from "node:crypto";

import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import { formatPaise } from "./money";
import { nowIso } from "./time";
import {
  SHAREABLE_FIELDS,
  SHAREABLE_FIELD_LABELS,
  type SessionUser,
  type ShareableField,
} from "./types";

export { SHAREABLE_FIELDS, SHAREABLE_FIELD_LABELS, type ShareableField };

export interface AccessRequestRow {
  id: string;
  requester_user_id: string;
  requester_name: string;
  requester_org_id: string;
  requester_org_name: string;
  candidate_user_id: string;
  candidate_name: string;
  candidate_email: string;
  purpose: string;
  status: string;
  created_at: string;
}

export interface ConsentGrantRow {
  id: string;
  offer_id: string;
  offer_reference: string;
  version_id: string;
  version_no: number;
  is_superseded: boolean;
  recipient_org_id: string;
  recipient_org_name: string;
  allowed_fields: ShareableField[];
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface SharedOfferProjection {
  grant_id: string;
  candidate_name: string;
  candidate_email: string;
  offer_reference: string;
  version_no: number;
  is_superseded: boolean;
  expires_at: string;
  allowed_fields: ShareableField[];
  existence_only: boolean;
  company: string | null;
  role_title: string | null;
  ctc_total: string | null;
  fixed_pay: string | null;
  variable_pay: string | null;
  joining_date: string | null;
  status: string | null;
}

export function requestOfferAccess(
  actor: SessionUser,
  input: { requesterOrgId: string; candidateEmail: string; purpose: string },
):
  | { ok: true; requestId: string }
  | { ok: false; code: string; message: string } {
  const membership = actor.memberships.find(
    (m) => m.org_id === input.requesterOrgId,
  );
  if (actor.platform_role !== "HR" || !membership) {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only an organization HR/recruiter member can request access.",
    };
  }

  const purpose = input.purpose.trim();
  if (purpose.length < 5 || purpose.length > 240) {
    return {
      ok: false,
      code: "INVALID_PURPOSE",
      message: "Provide a brief purpose (5 to 240 characters).",
    };
  }

  const db = getDb();
  const candidate = db
    .prepare(
      "SELECT id, name, email, platform_role FROM users WHERE lower(email) = ?",
    )
    .get(input.candidateEmail.trim().toLowerCase()) as
    | { id: string; name: string; email: string; platform_role: string }
    | undefined;

  if (!candidate || candidate.platform_role !== "CANDIDATE") {
    return {
      ok: false,
      code: "CANDIDATE_NOT_FOUND",
      message: "No candidate account matches that email.",
    };
  }

  const requestId = `req-${randomUUID()}`;
  const now = nowIso();

  transaction(db, () => {
    db.prepare(
      `INSERT INTO access_requests
         (id, requester_user_id, requester_org_id, candidate_user_id, offer_id, purpose, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, 'PENDING', ?, ?)`,
    ).run(
      requestId,
      actor.id,
      membership.org_id,
      candidate.id,
      purpose,
      now,
      now,
    );

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "ACCESS_REQUESTED",
      entityType: "access_request",
      entityId: requestId,
      payload: {
        requesterOrgId: membership.org_id,
        candidateUserId: candidate.id,
        purpose,
      },
    });

    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
       VALUES (?, ?, 'ACCESS_REQUEST', ?, ?, '/app', ?)`,
    ).run(
      `notif-${randomUUID()}`,
      candidate.id,
      `${membership.org_name} requested verified offer access`,
      `${actor.name} (${membership.org_name}) asked to view verified offer details: "${purpose}"`,
      now,
    );
  });

  return { ok: true, requestId };
}

export function listAccessRequestsForCandidate(
  candidateUserId: string,
): AccessRequestRow[] {
  const rows = getDb()
    .prepare(
      `SELECT r.id, r.requester_user_id, u.name AS requester_name,
              r.requester_org_id, org.name AS requester_org_name,
              r.candidate_user_id, c.name AS candidate_name, c.email AS candidate_email,
              r.purpose, r.status, r.created_at
         FROM access_requests r
         JOIN users u ON u.id = r.requester_user_id
         JOIN organizations org ON org.id = r.requester_org_id
         JOIN users c ON c.id = r.candidate_user_id
        WHERE r.candidate_user_id = ?
        ORDER BY r.created_at DESC`,
    )
    .all(candidateUserId) as unknown as AccessRequestRow[];

  return rows.map((row) => ({ ...row }));
}

export function listAccessRequestsForOrg(orgId: string): AccessRequestRow[] {
  const rows = getDb()
    .prepare(
      `SELECT r.id, r.requester_user_id, u.name AS requester_name,
              r.requester_org_id, org.name AS requester_org_name,
              r.candidate_user_id, c.name AS candidate_name, c.email AS candidate_email,
              r.purpose, r.status, r.created_at
         FROM access_requests r
         JOIN users u ON u.id = r.requester_user_id
         JOIN organizations org ON org.id = r.requester_org_id
         JOIN users c ON c.id = r.candidate_user_id
        WHERE r.requester_org_id = ?
        ORDER BY r.created_at DESC`,
    )
    .all(orgId) as unknown as AccessRequestRow[];

  return rows.map((row) => ({ ...row }));
}

export function grantOfferConsent(
  actor: SessionUser,
  input: {
    offerId: string;
    versionId: string;
    recipientOrgId: string;
    fields: string[];
    expiresInDays: number;
    requestId?: string | null;
  },
):
  | { ok: true; grantId: string }
  | { ok: false; code: string; message: string } {
  if (actor.platform_role !== "CANDIDATE") {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only candidates can grant sharing consent.",
    };
  }

  const validFields = input.fields.filter((f): f is ShareableField =>
    (SHAREABLE_FIELDS as readonly string[]).includes(f),
  );
  if (validFields.length === 0) {
    return {
      ok: false,
      code: "NO_FIELDS_SELECTED",
      message: "Select at least one field to share.",
    };
  }

  if (!Number.isFinite(input.expiresInDays) || input.expiresInDays < 1 || input.expiresInDays > 90) {
    return { ok: false, code: "INVALID_DURATION", message: "Choose an access duration between 1 and 90 days." };
  }
  const days = Math.round(input.expiresInDays);
  const db = getDb();

  const offer = db
    .prepare("SELECT id, candidate_user_id, reference, org_id FROM offers WHERE id = ?")
    .get(input.offerId) as
    | { id: string; candidate_user_id: string; reference: string; org_id: string }
    | undefined;
  if (!offer || offer.candidate_user_id !== actor.id) {
    return { ok: false, code: "NOT_FOUND", message: "Offer not found." };
  }

  const version = db
    .prepare("SELECT id, version_no FROM offer_versions WHERE id = ? AND offer_id = ?")
    .get(input.versionId, offer.id) as { id: string; version_no: number } | undefined;
  if (!version) {
    return {
      ok: false,
      code: "INVALID_VERSION",
      message: "Selected version does not belong to this offer.",
    };
  }

  const recipientOrg = db
    .prepare("SELECT id, name FROM organizations WHERE id = ?")
    .get(input.recipientOrgId) as { id: string; name: string } | undefined;
  if (!recipientOrg) {
    return {
      ok: false,
      code: "INVALID_ORG",
      message: "Recipient organization not found.",
    };
  }

  if (input.requestId) {
    const request = db.prepare(
      "SELECT id FROM access_requests WHERE id = ? AND candidate_user_id = ? AND requester_org_id = ? AND status = 'PENDING'",
    ).get(input.requestId, actor.id, recipientOrg.id);
    if (!request) {
      return { ok: false, code: "INVALID_REQUEST", message: "Choose a pending request from this recipient company." };
    }
  }

  const grantId = `grant-${randomUUID()}`;
  const now = nowIso();
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  transaction(db, () => {
    db.prepare(
      `INSERT INTO consent_grants
         (id, offer_id, version_id, candidate_user_id, recipient_org_id, request_id, allowed_fields_json, expires_at, revoked_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    ).run(
      grantId,
      offer.id,
      version.id,
      actor.id,
      recipientOrg.id,
      input.requestId?.trim() || null,
      JSON.stringify(validFields),
      expiresAt,
      now,
    );

    if (input.requestId) {
      db.prepare(
        "UPDATE access_requests SET status = 'GRANTED', updated_at = ? WHERE id = ? AND candidate_user_id = ?",
      ).run(now, input.requestId, actor.id);
    }

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "CONSENT_GRANTED",
      entityType: "consent_grant",
      entityId: grantId,
      payload: {
        offerId: offer.id,
        versionId: version.id,
        versionNo: version.version_no,
        recipientOrgId: recipientOrg.id,
        fields: validFields,
        expiresAt,
      },
    });

    const orgMembers = db
      .prepare("SELECT user_id FROM memberships WHERE org_id = ?")
      .all(recipientOrg.id) as Array<{ user_id: string }>;
    for (const member of orgMembers) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
         VALUES (?, ?, 'CONSENT_GRANTED', ?, ?, '/hr', ?)`,
      ).run(
        `notif-${randomUUID()}`,
        member.user_id,
        `${actor.name} shared ${offer.reference} (v${version.version_no})`,
        `Shared fields (${validFields.join(", ")}) until ${expiresAt.slice(0, 10)}.`,
        now,
      );
    }
  });

  return { ok: true, grantId };
}

export function revokeConsentGrant(
  actor: SessionUser,
  grantId: string,
): { ok: true; offerId: string } | { ok: false; code: string; message: string } {
  if (actor.platform_role !== "CANDIDATE") {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only candidates can revoke sharing consent.",
    };
  }

  const db = getDb();
  const grant = db
    .prepare(
      `SELECT g.id, g.offer_id, g.candidate_user_id, g.recipient_org_id, g.revoked_at,
              o.reference, org.name AS recipient_org_name
         FROM consent_grants g
         JOIN offers o ON o.id = g.offer_id
         JOIN organizations org ON org.id = g.recipient_org_id
        WHERE g.id = ?`,
    )
    .get(grantId) as
    | {
        id: string;
        offer_id: string;
        candidate_user_id: string;
        recipient_org_id: string;
        revoked_at: string | null;
        reference: string;
        recipient_org_name: string;
      }
    | undefined;

  if (!grant || grant.candidate_user_id !== actor.id) {
    return { ok: false, code: "NOT_FOUND", message: "Consent grant not found." };
  }

  if (grant.revoked_at) {
    return { ok: true, offerId: grant.offer_id };
  }

  const now = nowIso();
  transaction(db, () => {
    db.prepare("UPDATE consent_grants SET revoked_at = ? WHERE id = ?").run(
      now,
      grant.id,
    );

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "CONSENT_REVOKED",
      entityType: "consent_grant",
      entityId: grant.id,
      payload: {
        offerId: grant.offer_id,
        recipientOrgId: grant.recipient_org_id,
      },
    });

    const orgMembers = db
      .prepare("SELECT user_id FROM memberships WHERE org_id = ?")
      .all(grant.recipient_org_id) as Array<{ user_id: string }>;
    for (const member of orgMembers) {
      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
         VALUES (?, ?, 'CONSENT_REVOKED', ?, ?, '/hr', ?)`,
      ).run(
        `notif-${randomUUID()}`,
        member.user_id,
        `${actor.name} revoked access to ${grant.reference}`,
        `Consent grant for ${grant.recipient_org_name} was revoked.`,
        now,
      );
    }
  });

  return { ok: true, offerId: grant.offer_id };
}

export function listConsentGrantsForOffer(
  offerId: string,
  candidateUserId: string,
): ConsentGrantRow[] {
  const rows = getDb()
    .prepare(
      `SELECT g.id, g.offer_id, o.reference AS offer_reference, g.version_id,
              v.version_no, o.current_version_id, g.recipient_org_id,
              org.name AS recipient_org_name, g.allowed_fields_json,
              g.expires_at, g.revoked_at, g.created_at
         FROM consent_grants g
         JOIN offers o ON o.id = g.offer_id
         JOIN offer_versions v ON v.id = g.version_id
         JOIN organizations org ON org.id = g.recipient_org_id
        WHERE g.offer_id = ? AND g.candidate_user_id = ?
        ORDER BY g.created_at DESC`,
    )
    .all(offerId, candidateUserId) as Array<{
    id: string;
    offer_id: string;
    offer_reference: string;
    version_id: string;
    version_no: number;
    current_version_id: string | null;
    recipient_org_id: string;
    recipient_org_name: string;
    allowed_fields_json: string;
    expires_at: string;
    revoked_at: string | null;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    offer_id: row.offer_id,
    offer_reference: row.offer_reference,
    version_id: row.version_id,
    version_no: row.version_no,
    is_superseded:
      Boolean(row.current_version_id) && row.current_version_id !== row.version_id,
    recipient_org_id: row.recipient_org_id,
    recipient_org_name: row.recipient_org_name,
    allowed_fields: JSON.parse(row.allowed_fields_json) as ShareableField[],
    expires_at: row.expires_at,
    revoked_at: row.revoked_at,
    created_at: row.created_at,
  }));
}

export function countActiveGrantsForCandidate(candidateUserId: string): number {
  const now = nowIso();
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS count
         FROM consent_grants
        WHERE candidate_user_id = ? AND revoked_at IS NULL AND expires_at > ?`,
    )
    .get(candidateUserId, now) as { count: number };
  return row.count;
}

export function countInactiveGrantsForOrg(recipientOrgId: string): number {
  const now = nowIso();
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS count
         FROM consent_grants
        WHERE recipient_org_id = ?
          AND (revoked_at IS NOT NULL OR expires_at <= ?)`,
    )
    .get(recipientOrgId, now) as { count: number };
  return row.count;
}

/**
 * Server-enforced projection for a recipient organization.
 * Revoked or expired grants are never returned, and unshared fields are
 * strictly omitted (null) — PDF documents are never exposed here.
 */
export function listSharedOffersForOrg(
  recipientOrgId: string,
): SharedOfferProjection[] {
  const now = nowIso();
  const rows = getDb()
    .prepare(
      `SELECT g.id AS grant_id, g.expires_at, g.allowed_fields_json, g.version_id,
              o.reference AS offer_reference, o.status, o.current_version_id,
              org.name AS issuing_org_name,
              c.name AS candidate_name, c.email AS candidate_email,
              v.version_no, v.role_title, v.location, v.ctc_total_paise,
              v.fixed_pay_paise, v.variable_pay_paise, v.joining_date
         FROM consent_grants g
         JOIN offers o ON o.id = g.offer_id
         JOIN organizations org ON org.id = o.org_id
         JOIN users c ON c.id = g.candidate_user_id
         JOIN offer_versions v ON v.id = g.version_id
        WHERE g.recipient_org_id = ?
          AND g.revoked_at IS NULL
          AND g.expires_at > ?
        ORDER BY g.created_at DESC`,
    )
    .all(recipientOrgId, now) as Array<{
    grant_id: string;
    expires_at: string;
    allowed_fields_json: string;
    version_id: string;
    offer_reference: string;
    status: string;
    current_version_id: string | null;
    issuing_org_name: string;
    candidate_name: string;
    candidate_email: string;
    version_no: number;
    role_title: string;
    location: string | null;
    ctc_total_paise: number;
    fixed_pay_paise: number;
    variable_pay_paise: number;
    joining_date: string;
  }>;

  return rows.map((row) => {
    const allowed = new Set(JSON.parse(row.allowed_fields_json) as ShareableField[]);
    return {
      grant_id: row.grant_id,
      candidate_name: row.candidate_name,
      candidate_email: row.candidate_email,
      offer_reference: row.offer_reference,
      version_no: row.version_no,
      is_superseded:
        Boolean(row.current_version_id) && row.current_version_id !== row.version_id,
      expires_at: row.expires_at,
      allowed_fields: [...allowed],
      existence_only: allowed.has("existence_only"),
      company: allowed.has("company") ? row.issuing_org_name : null,
      role_title: allowed.has("role_title")
        ? row.location
          ? `${row.role_title} (${row.location})`
          : row.role_title
        : null,
      ctc_total: allowed.has("ctc_total") ? formatPaise(row.ctc_total_paise) : null,
      fixed_pay: allowed.has("fixed_pay") ? formatPaise(row.fixed_pay_paise) : null,
      variable_pay: allowed.has("variable_pay")
        ? formatPaise(row.variable_pay_paise)
        : null,
      joining_date: allowed.has("joining_date") ? row.joining_date : null,
      status: allowed.has("status") ? row.status : null,
    };
  });
}

export interface CrossOfferCheckResult {
  candidateFound: boolean;
  candidateName: string | null;
  hasActiveConsent: boolean;
  hasPendingRequest: boolean;
  sharedOffers: SharedOfferProjection[];
  message: string;
}

/**
 * Cross-offer check for external HR (Company B):
 * Strictly returns ONLY candidate-consented offer fields. If no consent is
 * active, returns zero details about whether or which offers the candidate holds.
 */
export function checkCandidateCrossOffer(
  requesterOrgId: string,
  candidateEmail: string,
): CrossOfferCheckResult {
  const email = candidateEmail.trim().toLowerCase();
  const db = getDb();
  const candidate = db
    .prepare(
      "SELECT id, name, email, platform_role FROM users WHERE lower(email) = ?",
    )
    .get(email) as
    | { id: string; name: string; email: string; platform_role: string }
    | undefined;

  if (!candidate || candidate.platform_role !== "CANDIDATE") {
    return {
      candidateFound: false,
      candidateName: null,
      hasActiveConsent: false,
      hasPendingRequest: false,
      sharedOffers: [],
      message: "No candidate account matches that email.",
    };
  }

  const sharedOffers = listSharedOffersForOrg(requesterOrgId).filter(
    (s) => s.candidate_email.toLowerCase() === email,
  );

  if (sharedOffers.length > 0) {
    return {
      candidateFound: true,
      candidateName: candidate.name,
      hasActiveConsent: true,
      hasPendingRequest: false,
      sharedOffers,
      message: `${candidate.name} has authorized ${sharedOffers.length} shared offer view(s) for your organization.`,
    };
  }

  const pending = db
    .prepare(
      `SELECT id FROM access_requests
        WHERE requester_org_id = ? AND candidate_user_id = ? AND status = 'PENDING'
        LIMIT 1`,
    )
    .get(requesterOrgId, candidate.id) as { id: string } | undefined;

  return {
    candidateFound: true,
    candidateName: candidate.name,
    hasActiveConsent: false,
    hasPendingRequest: Boolean(pending),
    sharedOffers: [],
    message: pending
      ? `Consent request is pending with ${candidate.name}. Private offer details are hidden until approved.`
      : `No active consent from ${candidate.name}. Send an access request to check verified offer status.`,
  };
}
