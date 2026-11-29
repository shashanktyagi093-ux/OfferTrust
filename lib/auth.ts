import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { appendAudit } from "./audit";
import { getDb, nowIso, transaction } from "./db";
import { notifyPlatformRole } from "./notifications";
import { hashPassword, verifyPassword } from "./password";
import {
  homeFor,
  type MembershipRow,
  type PlatformRole,
  type SessionUser,
  type UserRow,
} from "./types";

export const SESSION_COOKIE = "ot_session";
export const LAST_ACCOUNT_COOKIE = "ot_last_account";
const SESSION_DAYS = 7;
const REMEMBER_DAYS = 30;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function findUserByEmail(email: string): UserRow | undefined {
  return getDb()
    .prepare("SELECT * FROM users WHERE lower(email) = ?")
    .get(email.trim().toLowerCase()) as UserRow | undefined;
}

export function authenticate(
  email: string,
  password: string,
): UserRow | null {
  const user = findUserByEmail(email);
  if (!user) return null;
  return verifyPassword(password, user.password_hash) ? user : null;
}

export interface IssuedSession {
  token: string;
  maxAge: number;
}

/**
 * Persists a server-side session and returns the opaque token.
 * The caller is responsible for setting the HttpOnly cookie on the response,
 * so route handlers and server actions share one implementation.
 */
export function issueSession(userId: string, days = SESSION_DAYS): IssuedSession {
  const token = randomBytes(32).toString("base64url");
  const maxAge = days * 24 * 60 * 60;
  const expiresAt = new Date(Date.now() + maxAge * 1000).toISOString();

  getDb()
    .prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(randomUUID(), userId, sha256(token), expiresAt, nowIso());

  return { token, maxAge };
}

export function revokeSessionToken(token: string): void {
  getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

export { REMEMBER_DAYS, SESSION_DAYS };

export interface LastAccount {
  userId: string;
  name: string;
  email: string;
  role: PlatformRole;
}

/** Non-sensitive hint so the sign-in page can offer "continue as ...". */
export function encodeLastAccount(account: LastAccount): string {
  return Buffer.from(JSON.stringify(account), "utf8").toString("base64url");
}

export function decodeLastAccount(value: string | undefined): LastAccount | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as Partial<LastAccount>;
    if (
      typeof parsed.userId !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.email !== "string" ||
      !["CANDIDATE", "HR", "ADMIN", "COORDINATOR"].includes(parsed.role ?? "")
    ) {
      return null;
    }
    return parsed as LastAccount;
  } catch {
    return null;
  }
}

export async function getLastAccount(): Promise<LastAccount | null> {
  const store = await cookies();
  return decodeLastAccount(store.get(LAST_ACCOUNT_COOKIE)?.value);
}

export function hydrateSessionUser(user: {
  id: string;
  email: string;
  name: string;
  platform_role: PlatformRole;
}): SessionUser {
  const memberships = getDb()
    .prepare(
      `SELECT m.org_id, m.org_role, m.is_authorized_issuer,
              o.name AS org_name, o.approval_status
         FROM memberships m
         JOIN organizations o ON o.id = m.org_id
        WHERE m.user_id = ?`,
    )
    .all(user.id) as Array<
    Pick<
      MembershipRow,
      "org_id" | "org_role" | "is_authorized_issuer"
    > & { org_name: string; approval_status: SessionUser["memberships"][number]["approval_status"] }
  >;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    platform_role: user.platform_role,
    memberships: memberships.map((membership) => ({
      ...membership,
      is_authorized_issuer: Boolean(membership.is_authorized_issuer),
    })),
  };
}

/** Authenticates credentials and returns a full SessionUser including org memberships. */
export function authenticateSession(
  email: string,
  password: string,
): SessionUser | null {
  const row = authenticate(email, password);
  return row ? hydrateSessionUser(row) : null;
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.platform_role, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?`,
    )
    .get(sha256(token)) as
    | {
        id: string;
        email: string;
        name: string;
        platform_role: PlatformRole;
        expires_at: string;
      }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;

  return hydrateSessionUser(row);
});

export async function requireUser(
  allowed?: PlatformRole[],
): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if (allowed && !allowed.includes(user.platform_role)) {
    redirect(homeFor(user.platform_role));
  }
  return user;
}

export function primaryMembership(user: SessionUser) {
  return user.memberships[0] ?? null;
}

export type RegisterErrorCode =
  | "INVALID_ROLE"
  | "INVALID_NAME"
  | "INVALID_EMAIL"
  | "WEAK_PASSWORD"
  | "INVALID_ORG"
  | "EMAIL_EXISTS";

export type RegisterResult =
  | { ok: true; user: UserRow }
  | { ok: false; code: RegisterErrorCode; message: string };

function slugifyOrg(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "org"}-${randomBytes(3).toString("hex")}`;
}

export function registerUser(input: {
  role: "candidate" | "hiring";
  name: string;
  email: string;
  password: string;
  orgName?: string | null;
}): RegisterResult {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const orgName = (input.orgName ?? "").trim();

  if (input.role !== "candidate" && input.role !== "hiring") {
    return {
      ok: false,
      code: "INVALID_ROLE",
      message: "Self-registration is available for Candidate and Hiring team accounts.",
    };
  }

  if (name.length < 2 || name.length > 80) {
    return {
      ok: false,
      code: "INVALID_NAME",
      message: "Enter your full name (2 to 80 characters).",
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    return {
      ok: false,
      code: "INVALID_EMAIL",
      message: "Enter a valid email address.",
    };
  }

  if (password.length < 6 || password.length > 128) {
    return {
      ok: false,
      code: "WEAK_PASSWORD",
      message: "Password must be at least 6 characters.",
    };
  }

  if (input.role === "hiring" && (orgName.length < 2 || orgName.length > 120)) {
    return {
      ok: false,
      code: "INVALID_ORG",
      message: "Enter your company / organization name (2 to 120 characters).",
    };
  }

  const db = getDb();
  if (findUserByEmail(email)) {
    return {
      ok: false,
      code: "EMAIL_EXISTS",
      message: "An account with that email already exists. Sign in instead.",
    };
  }

  const userId = `user-${randomUUID()}`;
  const platformRole: PlatformRole =
    input.role === "hiring" ? "HR" : "CANDIDATE";
  const passwordHash = hashPassword(password);
  const now = nowIso();

  transaction(db, () => {
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, platform_role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(userId, email, name, passwordHash, platformRole, now);

    let orgId: string | null = null;
    if (platformRole === "HR") {
      orgId = `org-${randomUUID()}`;
      db.prepare(
        `INSERT INTO organizations (id, name, slug, approval_status, website, created_at)
         VALUES (?, ?, ?, 'PENDING', NULL, ?)`,
      ).run(orgId, orgName, slugifyOrg(orgName), now);

      db.prepare(
        `INSERT INTO memberships (id, user_id, org_id, org_role, is_authorized_issuer, created_at)
         VALUES (?, ?, ?, 'HR', 1, ?)`,
      ).run(`mem-${randomUUID()}`, userId, orgId, now);

      notifyPlatformRole(db, "ADMIN", {
        type: "ORG_PENDING",
        title: `New organization pending approval: ${orgName}`,
        body: `${name} (${email}) registered ${orgName} and is awaiting approval.`,
        link: "/admin",
        createdAt: now,
      });
    }

    appendAudit(db, {
      actorUserId: userId,
      actorRole: platformRole,
      action: "USER_REGISTERED",
      entityType: "user",
      entityId: userId,
      payload: { email, platformRole, orgId, orgName: orgId ? orgName : null },
    });
  });

  const created = findUserByEmail(email)!;
  return { ok: true, user: created };
}
