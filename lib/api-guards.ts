import { NextResponse } from "next/server";

import { getSessionUser } from "./auth";
import type { PlatformRole, SessionUser } from "./types";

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
  const origin = new URL(request.url).origin;
  const user = await getSessionUser();

  if (!user) {
    return { ok: false, response: redirectSeeOther(origin, "/sign-in") };
  }

  if (!allowedRoles.includes(user.platform_role)) {
    return { ok: false, response: plainError(forbiddenMessage, 403) };
  }

  return { ok: true, user, origin };
}
