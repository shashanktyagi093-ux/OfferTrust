import { NextResponse } from "next/server";

import {
  authenticate,
  encodeLastAccount,
  issueSession,
  LAST_ACCOUNT_COOKIE,
  REMEMBER_DAYS,
  SESSION_COOKIE,
} from "@/lib/auth";
import { homeFor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const remember = form.get("remember") === "on";
  const requestedRole = String(form.get("role") ?? "");
  const origin = new URL(request.url).origin;

  const user = authenticate(email, password);
  if (!user) {
    const params = new URLSearchParams({ error: "1" });
    if (requestedRole) params.set("role", requestedRole);
    if (email) params.set("email", email);
    return NextResponse.redirect(new URL(`/sign-in?${params}`, origin), {
      status: 303,
    });
  }

  const { token, maxAge } = issueSession(
    user.id,
    remember ? REMEMBER_DAYS : undefined,
  );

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

  // Remembered for the next visit, including after an explicit sign-out.
  response.cookies.set(
    LAST_ACCOUNT_COOKIE,
    encodeLastAccount({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.platform_role,
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: REMEMBER_DAYS * 24 * 60 * 60,
    },
  );

  return response;
}
