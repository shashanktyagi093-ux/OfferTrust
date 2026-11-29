import { getDb } from "./db";
import type { ApprovalStatus, OrgRole, PlatformRole } from "./types";

export interface CandidateOfferRow {
  id: string;
  reference: string;
  role_title: string | null;
  status: string;
  created_at: string;
  org_name: string;
  org_slug: string;
  approval_status: ApprovalStatus;
  document_id: string | null;
  filename: string | null;
  sha256: string | null;
  byte_size: number | null;
}

export function listOffersForCandidate(
  candidateUserId: string,
): CandidateOfferRow[] {
  const rows = getDb()
    .prepare(
      `SELECT o.id, o.reference, o.role_title, o.status, o.created_at,
              org.name AS org_name, org.slug AS org_slug,
              org.approval_status AS approval_status,
              d.id AS document_id, d.filename, d.sha256, d.byte_size
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
         LEFT JOIN documents d
           ON d.id = (
                SELECT id FROM documents
                 WHERE offer_id = o.id
                 ORDER BY created_at ASC
                 LIMIT 1
              )
        WHERE o.candidate_user_id = ?
        ORDER BY o.created_at DESC`,
    )
    .all(candidateUserId) as unknown as CandidateOfferRow[];

  // node:sqlite returns null-prototype objects; React 19 can only serialize
  // plain objects across the server/client boundary.
  return rows.map((row) => ({ ...row }));
}

export interface OrgDocumentRow {
  id: string;
  filename: string;
  sha256: string;
  byte_size: number;
  created_at: string;
  owner_name: string;
  reference: string | null;
  offer_id: string | null;
}

export function listDocumentsForOrg(orgId: string): OrgDocumentRow[] {
  const rows = getDb()
    .prepare(
      `SELECT d.id, d.filename, d.sha256, d.byte_size, d.created_at,
              u.name AS owner_name, o.reference, d.offer_id
         FROM documents d
         JOIN users u ON u.id = d.owner_user_id
         LEFT JOIN offers o ON o.id = d.offer_id
        WHERE d.org_id = ?
        ORDER BY d.created_at ASC`,
    )
    .all(orgId) as unknown as OrgDocumentRow[];

  return rows.map((row) => ({ ...row }));
}

export interface OrganizationListRow {
  id: string;
  name: string;
  slug: string;
  approval_status: ApprovalStatus;
  website: string | null;
  member_count: number;
  issuer_count: number;
  offer_count: number;
}

export function listOrganizations(): OrganizationListRow[] {
  return getDb()
    .prepare(
      `SELECT org.id, org.name, org.slug, org.approval_status, org.website,
              (SELECT COUNT(*) FROM memberships m WHERE m.org_id = org.id) AS member_count,
              (SELECT COUNT(*) FROM memberships m WHERE m.org_id = org.id AND m.is_authorized_issuer = 1) AS issuer_count,
              (SELECT COUNT(*) FROM offers o WHERE o.org_id = org.id) AS offer_count
         FROM organizations org
        ORDER BY CASE org.approval_status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END,
                 org.name ASC`,
    )
    .all() as unknown as OrganizationListRow[];
}

export interface MemberRow {
  id: string;
  name: string;
  email: string;
  platform_role: PlatformRole;
  org_role: OrgRole;
  is_authorized_issuer: number;
}

export function listMembersForOrg(orgId: string): MemberRow[] {
  return getDb()
    .prepare(
      `SELECT u.id, u.name, u.email, u.platform_role,
              m.org_role, m.is_authorized_issuer
         FROM memberships m
         JOIN users u ON u.id = m.user_id
        WHERE m.org_id = ?
        ORDER BY m.is_authorized_issuer DESC, u.name ASC`,
    )
    .all(orgId) as unknown as MemberRow[];
}

export interface PlatformStats {
  users: number;
  candidates: number;
  organizations: number;
  approvedOrganizations: number;
  pendingOrganizations: number;
  offers: number;
  documents: number;
}

export function platformStats(): PlatformStats {
  const db = getDb();
  const one = (sql: string): number =>
    (db.prepare(sql).get() as { count: number }).count;

  return {
    users: one("SELECT COUNT(*) AS count FROM users"),
    candidates: one(
      "SELECT COUNT(*) AS count FROM users WHERE platform_role = 'CANDIDATE'",
    ),
    organizations: one("SELECT COUNT(*) AS count FROM organizations"),
    approvedOrganizations: one(
      "SELECT COUNT(*) AS count FROM organizations WHERE approval_status = 'APPROVED'",
    ),
    pendingOrganizations: one(
      "SELECT COUNT(*) AS count FROM organizations WHERE approval_status = 'PENDING'",
    ),
    offers: one("SELECT COUNT(*) AS count FROM offers"),
    documents: one("SELECT COUNT(*) AS count FROM documents"),
  };
}

export function getOrganization(id: string) {
  return getDb()
    .prepare("SELECT * FROM organizations WHERE id = ?")
    .get(id) as
    | {
        id: string;
        name: string;
        slug: string;
        approval_status: ApprovalStatus;
        website: string | null;
        created_at: string;
      }
    | undefined;
}
