import { NextResponse } from "next/server";

import { authenticate, issueSession, SESSION_COOKIE } from "@/lib/auth";
import { homeFor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const origin = new URL(request.url).origin;

  const user = authenticate(email, password);
  if (!user) {
    return NextResponse.redirect(new URL("/sign-in?error=1", origin), {
      status: 303,
    });
  }

  const { token, maxAge } = issueSession(user.id);
  const response = NextResponse.redirect(
    new URL(homeFor(user.platform_role), origin),
    { status: 303 },
  );

  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });

  return response;
}
