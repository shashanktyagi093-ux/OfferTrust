import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { getDb } from "./db";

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

/** Validates real calendar dates formatted strictly as YYYY-MM-DD. */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Computes a deterministic SHA-256 fingerprint for an immutable offer version. */
export function computeVersionContentHash(payload: Record<string, unknown>): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

/** Checks whether an organization or issuing user is blocked by an active blacklist entry. */
export function findActiveBlacklistEntry(
  db: DatabaseSync,
  orgId: string,
  userId: string,
): { id: string; reason: string } | undefined {
  return db
    .prepare(
      `SELECT id, reason FROM blacklist_entries
        WHERE status = 'ACTIVE' AND (subject_org_id = ? OR subject_user_id = ?)
        LIMIT 1`,
    )
    .get(orgId, userId) as { id: string; reason: string } | undefined;
}

/** Retrieves a full offer record together with its version timeline and attached PDF metadata. */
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

/** Lists all official offers published by a specific organization. */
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

/** Returns immutable offer versions in ascending order for an offer ID. */
export function listVersionsForOffer(offerId: string): OfferVersionView[] {
  return getOfferDetail(offerId)?.versions ?? [];
}

/** Counts total rows in the tamper-evident audit ledger. */
export function countAuditEntries(db: DatabaseSync): number {
  return (
    db.prepare("SELECT COUNT(*) AS count FROM audit_events").get() as {
      count: number;
    }
  ).count;
}
