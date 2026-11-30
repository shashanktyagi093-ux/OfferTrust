import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { getRequestOrigin, isSecureRequest } from "@/lib/api-guards";
import { revokeSessionToken, SESSION_COOKIE } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) revokeSessionToken(token);

  const response = NextResponse.redirect(new URL("/", getRequestOrigin(request)), {
    status: 303,
  });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}
