import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getDb, nowIso } from "./db";
import { verifyPassword } from "./password";
import {
  homeFor,
  type MembershipRow,
  type PlatformRole,
  type SessionUser,
  type UserRow,
} from "./types";

export const SESSION_COOKIE = "ot_session";
const SESSION_DAYS = 7;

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
export function issueSession(userId: string): IssuedSession {
  const token = randomBytes(32).toString("base64url");
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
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

  const memberships = db
    .prepare(
      `SELECT m.org_id, m.org_role, m.is_authorized_issuer,
              o.name AS org_name, o.approval_status
         FROM memberships m
         JOIN organizations o ON o.id = m.org_id
        WHERE m.user_id = ?`,
    )
    .all(row.id) as Array<
    Pick<
      MembershipRow,
      "org_id" | "org_role" | "is_authorized_issuer"
    > & { org_name: string; approval_status: SessionUser["memberships"][number]["approval_status"] }
  >;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    platform_role: row.platform_role,
    memberships: memberships.map((membership) => ({
      ...membership,
      is_authorized_issuer: Boolean(membership.is_authorized_issuer),
    })),
  };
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
