import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { appendAudit } from "./audit";
import { getDb, nowIso, transaction } from "./db";
import { notifyPlatformRole } from "./notifications";
import { hashPassword, verifyPassword } from "./password";
import { getSigningKey } from "./signing-key";
import {
  homeFor,
  type MembershipRow,
  type OrgRole,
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

interface SignedSessionClaims {
  jti: string;
  uid: string;
  email: string;
  name: string;
  role: PlatformRole;
  exp: number;
  org?: {
    id: string;
    name: string;
    orgRole: OrgRole;
    isAuthorizedIssuer: boolean;
    approvalStatus: "PENDING" | "APPROVED" | "SUSPENDED";
  };
}

function signSessionClaims(claims: SignedSessionClaims): string {
  const payload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("base64url");
  return `ot1.${payload}.${sig}`;
}

/** Verifies an HMAC-signed `ot1.` session token when validating across stateless lambdas. */
export function verifySignedSessionToken(token: string): SignedSessionClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "ot1") return null;
  const [, payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as Partial<SignedSessionClaims>;
    if (
      typeof parsed.uid !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.exp !== "number" ||
      !["CANDIDATE", "HR", "ADMIN", "COORDINATOR"].includes(parsed.role ?? "")
    ) {
      return null;
    }
    if (parsed.exp <= Date.now()) return null;
    return parsed as SignedSessionClaims;
  } catch {
    return null;
  }
}

/**
 * Persists a server-side session and returns an HMAC-signed token.
 * Locally, sessions are strictly backed by SQLite; on Vercel serverless, separate
 * lambdas can verify the same HMAC-signed token seamlessly via `ot_session`.
 */
export function issueSession(userId: string, days = SESSION_DAYS): IssuedSession {
  const db = getDb();
  const maxAge = days * 24 * 60 * 60;
  const exp = Date.now() + maxAge * 1000;
  const expiresAt = new Date(exp).toISOString();

  const user = db
    .prepare("SELECT id, email, name, platform_role FROM users WHERE id = ?")
    .get(userId) as
    | { id: string; email: string; name: string; platform_role: PlatformRole }
    | undefined;

  let token: string;
  if (user) {
    const membership = db
      .prepare(
        `SELECT m.org_id, m.org_role, m.is_authorized_issuer,
                o.name AS org_name, o.approval_status
           FROM memberships m
           JOIN organizations o ON o.id = m.org_id
          WHERE m.user_id = ?
          LIMIT 1`,
      )
      .get(userId) as
      | {
          org_id: string;
          org_role: OrgRole;
          is_authorized_issuer: number;
          org_name: string;
          approval_status: "PENDING" | "APPROVED" | "SUSPENDED";
        }
      | undefined;

    token = signSessionClaims({
      jti: randomBytes(12).toString("base64url"),
      uid: user.id,
      email: user.email,
      name: user.name,
      role: user.platform_role,
      exp,
      org: membership
        ? {
            id: membership.org_id,
            name: membership.org_name,
            orgRole: membership.org_role,
            isAuthorizedIssuer: Boolean(membership.is_authorized_issuer),
            approvalStatus: membership.approval_status,
          }
        : undefined,
    });
  } else {
    token = randomBytes(32).toString("base64url");
  }

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(randomUUID(), userId, sha256(token), expiresAt, nowIso());

  return { token, maxAge };
}

export function revokeSessionToken(token: string): void {
  const db = getDb();
  const hash = sha256(token);
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hash);
  db.prepare(
    `INSERT OR IGNORE INTO revoked_sessions (token_hash, revoked_at)
     VALUES (?, ?)`,
  ).run(hash, nowIso());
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
  const tokenHash = sha256(token);
  const revoked = db
    .prepare("SELECT 1 FROM revoked_sessions WHERE token_hash = ?")
    .get(tokenHash);
  if (revoked) return null;

  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.platform_role, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?`,
    )
    .get(tokenHash) as
    | {
        id: string;
        email: string;
        name: string;
        platform_role: PlatformRole;
        expires_at: string;
      }
    | undefined;

  if (row) {
    if (new Date(row.expires_at).getTime() < Date.now()) return null;
    return hydrateSessionUser(row);
  }

  // On Vercel serverless deployments, different routes execute in separate lambdas
  // with isolated /tmp SQLite files. Fall back cleanly to HMAC-signed claims when
  // process.env.VERCEL is present and materialize missing non-seed users if needed.
  if (!process.env.VERCEL) return null;

  const claims = verifySignedSessionToken(token);
  if (!claims) return null;

  const existingUser = db
    .prepare("SELECT id, email, name, platform_role FROM users WHERE id = ?")
    .get(claims.uid) as
    | { id: string; email: string; name: string; platform_role: PlatformRole }
    | undefined;

  if (!existingUser) {
    const now = nowIso();
    db.prepare(
      `INSERT OR IGNORE INTO users (id, email, name, password_hash, platform_role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      claims.uid,
      claims.email,
      claims.name,
      "scrypt$serverless$stateless",
      claims.role,
      now,
    );

    if (claims.org) {
      db.prepare(
        `INSERT OR IGNORE INTO organizations (id, name, slug, approval_status, website, created_at)
         VALUES (?, ?, ?, ?, NULL, ?)`,
      ).run(
        claims.org.id,
        claims.org.name,
        `${claims.org.id}`,
        claims.org.approvalStatus,
        now,
      );
      db.prepare(
        `INSERT OR IGNORE INTO memberships (id, user_id, org_id, org_role, is_authorized_issuer, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        `mem-${claims.uid}-${claims.org.id}`,
        claims.uid,
        claims.org.id,
        claims.org.orgRole,
        claims.org.isAuthorizedIssuer ? 1 : 0,
        now,
      );
    }
  }

  return hydrateSessionUser(
    existingUser ?? {
      id: claims.uid,
      email: claims.email,
      name: claims.name,
      platform_role: claims.role,
    },
  );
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
