import { randomUUID } from "node:crypto";

import { analyzeSubmissionIntegrity, type IntegrityAssessment } from "./ai-inspector";
import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import type { ExtractedOfferData } from "./extractor";
import { formatPaise } from "./money";
import { getOfferDetail, type OfferDetail, type OfferVersionView } from "./offers";
import { nowIso } from "./time";
import type { SessionUser } from "./types";

export interface DiscrepancyItem {
  field: string;
  officialValue: string;
  claimedValue: string;
  page: number | null;
  excerpt: string | null;
}

export interface OrgSubmissionQueueRow {
  id: string;
  candidate_user_id: string;
  candidate_name: string;
  candidate_email: string;
  offer_id: string | null;
  matched_offer_id: string | null;
  claimed_company: string;
  claimed_reference: string | null;
  claimed_role_title: string | null;
  document_id: string;
  filename: string;
  sha256: string;
  verification_status: string;
  is_duplicate: number;
  duplicate_of_submission_id: string | null;
  created_at: string;
  extraction_status: string | null;
  extracted: ExtractedOfferData | null;
  discrepancies: DiscrepancyItem[];
  assessment: IntegrityAssessment;
}

function compareAgainstVersion(
  extracted: ExtractedOfferData,
  offer: OfferDetail,
  version: OfferVersionView,
  submittingCandidate?: { id: string; name: string },
): DiscrepancyItem[] {
  const discrepancies: DiscrepancyItem[] = [];
  const evidenceFor = (field: string) =>
    extracted.evidence.find((e) => e.field === field) ?? null;

  if (
    submittingCandidate &&
    submittingCandidate.id !== offer.candidate_id
  ) {
    const ev = evidenceFor("candidate");
    discrepancies.push({
      field: "Recipient account",
      officialValue: offer.candidate_name,
      claimedValue: `Uploaded by ${submittingCandidate.name}`,
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  if (
    extracted.reference &&
    extracted.reference.toUpperCase() !== offer.reference.toUpperCase()
  ) {
    const ev = evidenceFor("reference");
    discrepancies.push({
      field: "Offer reference",
      officialValue: offer.reference,
      claimedValue: extracted.reference,
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  if (
    extracted.candidate &&
    extracted.candidate.trim().toLowerCase() !==
      offer.candidate_name.trim().toLowerCase()
  ) {
    const ev = evidenceFor("candidate");
    discrepancies.push({
      field: "Candidate name",
      officialValue: offer.candidate_name,
      claimedValue: extracted.candidate,
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  if (
    extracted.currency &&
    extracted.currency.toUpperCase() !== version.currency.toUpperCase()
  ) {
    const ev = evidenceFor("currency");
    discrepancies.push({
      field: "Currency",
      officialValue: version.currency,
      claimedValue: extracted.currency,
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  if (
    extracted.payPeriod &&
    extracted.payPeriod.toUpperCase() !== version.pay_period.toUpperCase()
  ) {
    const ev = evidenceFor("payPeriod");
    discrepancies.push({
      field: "Pay period",
      officialValue: version.pay_period,
      claimedValue: extracted.payPeriod,
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  if (
    extracted.fixedPayPaise !== null &&
    extracted.fixedPayPaise !== version.fixed_pay_paise
  ) {
    const ev = evidenceFor("fixedPay");
    discrepancies.push({
      field: "Fixed pay",
      officialValue: formatPaise(version.fixed_pay_paise),
      claimedValue: formatPaise(extracted.fixedPayPaise),
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  if (
    extracted.variablePayPaise !== null &&
    extracted.variablePayPaise !== version.variable_pay_paise
  ) {
    const ev = evidenceFor("variablePay");
    discrepancies.push({
      field: "Variable pay",
      officialValue: formatPaise(version.variable_pay_paise),
      claimedValue: formatPaise(extracted.variablePayPaise),
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  if (
    extracted.ctcTotalPaise !== null &&
    extracted.ctcTotalPaise !== version.ctc_total_paise
  ) {
    const ev = evidenceFor("ctcTotal");
    discrepancies.push({
      field: "Total CTC",
      officialValue: formatPaise(version.ctc_total_paise),
      claimedValue: formatPaise(extracted.ctcTotalPaise),
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  if (
    extracted.joiningDate &&
    extracted.joiningDate !== version.joining_date
  ) {
    const ev = evidenceFor("joiningDate");
    discrepancies.push({
      field: "Joining date",
      officialValue: version.joining_date,
      claimedValue: extracted.joiningDate,
      page: ev?.page ?? null,
      excerpt: ev?.excerpt ?? null,
    });
  }

  return discrepancies;
}

export function compareSubmissionWithOfferDetail(
  extracted: ExtractedOfferData | null,
  offer: OfferDetail | null,
  submittingCandidate?: { id: string; name: string },
): {
  discrepancies: DiscrepancyItem[];
  matchedVersion: OfferVersionView | null;
  isHistoricalMatch: boolean;
} {
  if (!extracted || !offer || offer.versions.length === 0) {
    return { discrepancies: [], matchedVersion: null, isHistoricalMatch: false };
  }

  const current =
    offer.versions.find((v) => v.id === offer.current_version_id) ??
    offer.versions.at(-1)!;
  const currentDiscrepancies = compareAgainstVersion(
    extracted,
    offer,
    current,
    submittingCandidate,
  );

  const hasCompensation =
    extracted.fixedPayPaise !== null && extracted.ctcTotalPaise !== null;

  if (currentDiscrepancies.length === 0) {
    return {
      discrepancies: [],
      matchedVersion: current,
      isHistoricalMatch: false,
    };
  }

  // Check authorized historical versions (newest first) so a genuine v1 copy
  // uploaded after v2 is issued is recognized as "Matches v1 · Superseded".
  if (hasCompensation) {
    const historical = [...offer.versions]
      .filter((v) => v.id !== current.id)
      .reverse();
    for (const prev of historical) {
      const prevDiscrepancies = compareAgainstVersion(
        extracted,
        offer,
        prev,
        submittingCandidate,
      );
      if (prevDiscrepancies.length === 0) {
        return {
          discrepancies: [],
          matchedVersion: prev,
          isHistoricalMatch: true,
        };
      }
    }
  }

  return {
    discrepancies: currentDiscrepancies,
    matchedVersion: current,
    isHistoricalMatch: false,
  };
}

export function compareSubmissionWithOffer(
  extracted: ExtractedOfferData | null,
  offer: OfferDetail | null,
): DiscrepancyItem[] {
  return compareSubmissionWithOfferDetail(extracted, offer).discrepancies;
}

export function listOrgVerificationQueue(orgId: string): OrgSubmissionQueueRow[] {
  const db = getDb();
  const org = db
    .prepare("SELECT id, name, slug FROM organizations WHERE id = ?")
    .get(orgId) as { id: string; name: string; slug: string } | undefined;
  if (!org) return [];

  const rows = db
    .prepare(
      `SELECT s.id, s.candidate_user_id, u.name AS candidate_name,
              u.email AS candidate_email, s.offer_id, s.claimed_company,
              s.claimed_reference, s.claimed_role_title, s.document_id,
              d.filename, d.sha256, s.verification_status, s.is_duplicate,
              s.duplicate_of_submission_id, s.created_at,
              e.status AS extraction_status, e.extracted_json
         FROM candidate_submissions s
         JOIN users u ON u.id = s.candidate_user_id
         JOIN documents d ON d.id = s.document_id
         LEFT JOIN submission_extractions e ON e.submission_id = s.id
         LEFT JOIN offers o ON o.id = s.offer_id
        WHERE o.org_id = ?
           OR lower(s.claimed_company) LIKE ?
        ORDER BY s.created_at DESC`,
    )
    .all(orgId, `%${org.name.toLowerCase()}%`) as Array<{
    id: string;
    candidate_user_id: string;
    candidate_name: string;
    candidate_email: string;
    offer_id: string | null;
    claimed_company: string;
    claimed_reference: string | null;
    claimed_role_title: string | null;
    document_id: string;
    filename: string;
    sha256: string;
    verification_status: string;
    is_duplicate: number;
    duplicate_of_submission_id: string | null;
    created_at: string;
    extraction_status: string | null;
    extracted_json: string | null;
  }>;

  return rows.map((row) => {
    let extracted: ExtractedOfferData | null = null;
    if (row.extracted_json) {
      try {
        extracted = JSON.parse(row.extracted_json) as ExtractedOfferData;
      } catch {
        extracted = null;
      }
    }

    let matchedOfferId = row.offer_id;
    if (!matchedOfferId && row.claimed_reference) {
      const matched = db
        .prepare(
          "SELECT id FROM offers WHERE org_id = ? AND upper(reference) = ?",
        )
        .get(orgId, row.claimed_reference.toUpperCase()) as
        | { id: string }
        | undefined;
      matchedOfferId = matched?.id ?? null;
    }

    const offer = matchedOfferId ? getOfferDetail(matchedOfferId) : null;
    const comparison = compareSubmissionWithOfferDetail(extracted, offer, {
      id: row.candidate_user_id,
      name: row.candidate_name,
    });
    const assessment = analyzeSubmissionIntegrity({
      extracted,
      offer,
      discrepancies: comparison.discrepancies,
      matchedVersion: comparison.matchedVersion,
      isHistoricalMatch: comparison.isHistoricalMatch,
      isDuplicate: row.is_duplicate === 1,
    });

    return {
      id: row.id,
      candidate_user_id: row.candidate_user_id,
      candidate_name: row.candidate_name,
      candidate_email: row.candidate_email,
      offer_id: row.offer_id,
      matched_offer_id: matchedOfferId,
      claimed_company: row.claimed_company,
      claimed_reference: row.claimed_reference,
      claimed_role_title: row.claimed_role_title,
      document_id: row.document_id,
      filename: row.filename,
      sha256: row.sha256,
      verification_status: row.verification_status,
      is_duplicate: row.is_duplicate,
      duplicate_of_submission_id: row.duplicate_of_submission_id,
      created_at: row.created_at,
      extraction_status: row.extraction_status,
      extracted,
      discrepancies: comparison.discrepancies,
      assessment,
    };
  });
}

export type VerificationDecisionType = "VERIFIED" | "REJECTED" | "EXPIRED";

export type VerificationDecisionResult =
  | { ok: true; decision: VerificationDecisionType }
  | {
      ok: false;
      code: "NOT_FOUND" | "NOT_AUTHORIZED" | "INVALID_REASON" | "INVALID_DECISION";
      message: string;
    };

export function decideSubmissionVerification(
  actor: SessionUser,
  input: {
    submissionId: string;
    orgId: string;
    decision: VerificationDecisionType;
    reason: string;
  },
): VerificationDecisionResult {
  if (!["VERIFIED", "REJECTED", "EXPIRED"].includes(input.decision)) {
    return {
      ok: false,
      code: "INVALID_DECISION",
      message: "Choose Verified, Rejected, or Expired.",
    };
  }

  const reason = input.reason.trim();
  if (reason.length < 5) {
    return {
      ok: false,
      code: "INVALID_REASON",
      message: "Provide a written reason (at least 5 characters).",
    };
  }

  const membership = actor.memberships.find(
    (m) =>
      m.org_id === input.orgId &&
      (m.org_role === "HR" || m.org_role === "ADMIN") &&
      m.approval_status === "APPROVED",
  );
  if (actor.platform_role !== "HR" || !membership) {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "Only an approved HR member of this organization can verify letters.",
    };
  }

  const queue = listOrgVerificationQueue(input.orgId);
  const item = queue.find((row) => row.id === input.submissionId);
  if (!item) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Submission not found for your organization.",
    };
  }

  const db = getDb();
  const now = nowIso();

  transaction(db, () => {
    db.prepare(
      `UPDATE candidate_submissions
          SET verification_status = ?,
              notes = ?,
              updated_at = ?
        WHERE id = ?`,
    ).run(input.decision, reason, now, item.id);

    db.prepare(
      `INSERT INTO verification_decisions
         (id, submission_id, offer_id, decided_by_user_id, decision, reason, discrepancies_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      `ver-${randomUUID()}`,
      item.id,
      item.matched_offer_id,
      actor.id,
      input.decision,
      reason,
      JSON.stringify(item.discrepancies),
      now,
    );

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: `SUBMISSION_${input.decision}`,
      entityType: "candidate_submission",
      entityId: item.id,
      payload: {
        orgId: input.orgId,
        offerId: item.matched_offer_id,
        decision: input.decision,
        reason,
        discrepancyCount: item.discrepancies.length,
      },
    });

    db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
       VALUES (?, ?, 'VERIFICATION_DECISION', ?, ?, '/app', ?)`,
    ).run(
      `notif-${randomUUID()}`,
      item.candidate_user_id,
      `Letter ${input.decision.toLowerCase()}: ${item.claimed_reference ?? item.filename}`,
      `${membership.org_name} marked your upload ${input.decision}: ${reason}`,
      now,
    );
  });

  return { ok: true, decision: input.decision };
}
