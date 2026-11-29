export type PlatformRole = "CANDIDATE" | "HR" | "ADMIN" | "COORDINATOR";

export type OrgRole = "RECRUITER" | "HR" | "ADMIN";

export type ApprovalStatus = "PENDING" | "APPROVED" | "SUSPENDED";

export type OfferStatus =
  | "OFFERED"
  | "ACCEPTED"
  | "DECLINED"
  | "WITHDRAWN"
  | "JOINED";

export type VerificationStatus =
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "REJECTED"
  | "EXPIRED";

export const SHAREABLE_FIELDS = [
  "existence_only",
  "company",
  "role_title",
  "ctc_total",
  "fixed_pay",
  "variable_pay",
  "joining_date",
  "status",
] as const;

export type ShareableField = (typeof SHAREABLE_FIELDS)[number];

export const SHAREABLE_FIELD_LABELS: Record<ShareableField, string> = {
  existence_only: "Offer existence only (verified offer held)",
  company: "Issuing company",
  role_title: "Role & location",
  ctc_total: "Total CTC",
  fixed_pay: "Fixed pay",
  variable_pay: "Variable pay",
  joining_date: "Joining date",
  status: "Offer status",
};

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  platform_role: PlatformRole;
  created_at: string;
}

export interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  approval_status: ApprovalStatus;
  website: string | null;
  created_at: string;
}

export interface MembershipRow {
  id: string;
  user_id: string;
  org_id: string;
  org_role: OrgRole;
  is_authorized_issuer: number;
  created_at: string;
}

export interface SessionRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  created_at: string;
}

export interface OfferRow {
  id: string;
  org_id: string;
  candidate_user_id: string;
  reference: string;
  role_title: string | null;
  status: string;
  created_at: string;
}

export interface DocumentRow {
  id: string;
  owner_user_id: string;
  org_id: string | null;
  offer_id: string | null;
  filename: string;
  mime: string;
  byte_size: number;
  sha256: string;
  storage_key: string;
  created_at: string;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  platform_role: PlatformRole;
  memberships: Array<{
    org_id: string;
    org_role: OrgRole;
    is_authorized_issuer: boolean;
    org_name: string;
    approval_status: ApprovalStatus;
  }>;
}

export const ROLE_LABELS: Record<PlatformRole, string> = {
  CANDIDATE: "Candidate",
  HR: "Hiring team",
  ADMIN: "Platform admin",
  COORDINATOR: "Placement coordinator",
};

export function homeFor(role: PlatformRole): string {
  switch (role) {
    case "CANDIDATE":
      return "/app";
    case "HR":
      return "/hr";
    case "ADMIN":
      return "/admin";
    case "COORDINATOR":
      return "/coordinator";
  }
}
