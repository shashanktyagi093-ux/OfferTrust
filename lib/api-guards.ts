import { NextResponse } from "next/server";

import {
  encodeLastAccount,
  getSessionUser,
  LAST_ACCOUNT_COOKIE,
  REMEMBER_DAYS,
  SESSION_COOKIE,
  type IssuedSession,
  type LastAccount,
} from "./auth";
import type { PlatformRole, SessionUser } from "./types";

/**
 * Resolves the external request origin safely across reverse proxies (Vercel) and localhost.
 */
export function getRequestOrigin(request: Request): string {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  if (forwardedHost) {
    return `${forwardedProto || "https"}://${forwardedHost}`;
  }

  return new URL(request.url).origin;
}

/**
 * Returns true when the incoming request arrived over HTTPS (locally uses false so HTTP works).
 */
export function isSecureRequest(request: Request): boolean {
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto) return forwardedProto === "https";
  return new URL(request.url).protocol === "https:";
}

/**
 * Writes session and remembered-account HTTP-only cookies onto a redirect/API response.
 */
export function setAuthCookies(
  response: NextResponse,
  request: Request,
  session: IssuedSession,
  account: LastAccount,
): void {
  const secure = isSecureRequest(request);
  response.cookies.set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: session.maxAge,
  });

  response.cookies.set(LAST_ACCOUNT_COOKIE, encodeLastAccount(account), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: REMEMBER_DAYS * 24 * 60 * 60,
  });
}

/**
 * Creates a UTF-8 plain text response for explicit HTTP status errors.
 */
export function plainError(message: string, status: number): NextResponse {
  return new NextResponse(message, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

/**
 * Returns a 303 See Other redirect relative to the incoming request origin.
 */
export function redirectSeeOther(origin: string, locationPath: string): NextResponse {
  return NextResponse.redirect(new URL(locationPath, origin), { status: 303 });
}

export type FormActorResult =
  | { ok: true; user: SessionUser; origin: string }
  | { ok: false; response: NextResponse };

/**
 * Enforces session authentication and platform role authorization on form-POST API routes.
 */
export async function requireFormActor(
  request: Request,
  allowedRoles: PlatformRole[],
  forbiddenMessage: string,
): Promise<FormActorResult> {
  const origin = getRequestOrigin(request);
  const user = await getSessionUser();

  if (!user) {
    return { ok: false, response: redirectSeeOther(origin, "/sign-in") };
  }

  if (!allowedRoles.includes(user.platform_role)) {
    return { ok: false, response: plainError(forbiddenMessage, 403) };
  }

  return { ok: true, user, origin };
}
