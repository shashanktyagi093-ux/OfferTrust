import { getDb } from "./db";
import { nowIso } from "./time";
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
  version_no: number | null;
  fixed_pay_paise: number | null;
  variable_pay_paise: number | null;
  joining_bonus_paise: number | null;
  equity_value_paise: number | null;
  ctc_total_paise: number | null;
  joining_date: string | null;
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
      `SELECT o.id, o.reference, o.status, o.created_at,
              org.name AS org_name, org.slug AS org_slug,
              org.approval_status AS approval_status,
              v.role_title, v.version_no, v.fixed_pay_paise, v.variable_pay_paise,
              v.joining_bonus_paise, v.equity_value_paise, v.ctc_total_paise, v.joining_date,
              d.id AS document_id, d.filename, d.sha256, d.byte_size
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
         LEFT JOIN offer_versions v ON v.id = o.current_version_id
         LEFT JOIN documents d ON d.id = v.document_id
        WHERE o.candidate_user_id = ?
        ORDER BY o.created_at DESC`,
    )
    .all(candidateUserId) as unknown as CandidateOfferRow[];

  // node:sqlite returns null-prototype objects; React 19 can only serialize
  // plain objects across the server/client boundary.
  return rows.map((row) => ({ ...row }));
}

export interface OwnerDocumentRow {
  id: string;
  filename: string;
  sha256: string;
  byte_size: number;
  created_at: string;
  org_name: string | null;
}

/**
 * Letters the candidate holds that are not yet attached to an official offer
 * record. Kept visible so the Phase 1 access demo still has something to open
 * before an issuer publishes OT-001.
 */
export function listUnlinkedDocumentsForOwner(
  userId: string,
): OwnerDocumentRow[] {
  const rows = getDb()
    .prepare(
      `SELECT d.id, d.filename, d.sha256, d.byte_size, d.created_at,
              org.name AS org_name
         FROM documents d
         LEFT JOIN organizations org ON org.id = d.org_id
        WHERE d.owner_user_id = ? AND d.offer_id IS NULL
        ORDER BY d.created_at ASC`,
    )
    .all(userId) as unknown as OwnerDocumentRow[];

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

export interface ApprovalRow {
  id: string;
  org_id: string;
  decision: string;
  reason: string;
  created_at: string;
  decided_by_name: string;
}

export function getLatestApproval(orgId: string): ApprovalRow | undefined {
  const row = getDb()
    .prepare(
      `SELECT a.id, a.org_id, a.decision, a.reason, a.created_at,
              u.name AS decided_by_name
         FROM org_approvals a
         JOIN users u ON u.id = a.decided_by_user_id
        WHERE a.org_id = ?
        ORDER BY a.created_at DESC
        LIMIT 1`,
    )
    .get(orgId) as ApprovalRow | undefined;

  return row ? { ...row } : undefined;
}

export function listApprovals(orgId: string): ApprovalRow[] {
  const rows = getDb()
    .prepare(
      `SELECT a.id, a.org_id, a.decision, a.reason, a.created_at,
              u.name AS decided_by_name
         FROM org_approvals a
         JOIN users u ON u.id = a.decided_by_user_id
        WHERE a.org_id = ?
        ORDER BY a.created_at DESC`,
    )
    .all(orgId) as unknown as ApprovalRow[];

  return rows.map((row) => ({ ...row }));
}

export interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export function listNotificationsForUser(
  userId: string,
  limit = 20,
): NotificationRow[] {
  const rows = getDb()
    .prepare(
      `SELECT id, user_id, type, title, body, link, read_at, created_at
         FROM notifications
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT ?`,
    )
    .all(userId, limit) as unknown as NotificationRow[];

  return rows.map((row) => ({ ...row }));
}

export function markNotificationRead(userId: string, notificationId: string): void {
  getDb()
    .prepare(
      "UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL",
    )
    .run(nowIso(), notificationId, userId);
}

export function markAllNotificationsRead(userId: string): void {
  getDb()
    .prepare(
      "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
    )
    .run(nowIso(), userId);
}
