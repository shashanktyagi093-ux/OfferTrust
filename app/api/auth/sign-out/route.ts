import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { revokeSessionToken, SESSION_COOKIE } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) revokeSessionToken(token);

  const response = NextResponse.redirect(new URL("/", new URL(request.url).origin), {
    status: 303,
  });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
