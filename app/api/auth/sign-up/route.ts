import { NextResponse } from "next/server";

import {
  encodeLastAccount,
  issueSession,
  LAST_ACCOUNT_COOKIE,
  registerUser,
  REMEMBER_DAYS,
  SESSION_COOKIE,
} from "@/lib/auth";
import { homeFor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const form = await request.formData();
  const role = String(form.get("role") ?? "");
  const name = String(form.get("name") ?? "");
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const orgName = String(form.get("org_name") ?? "");
  const remember = form.get("remember") === "on";
  const origin = new URL(request.url).origin;

  const result = registerUser({
    role: role === "hiring" ? "hiring" : role === "candidate" ? "candidate" : ("" as "candidate"),
    name,
    email,
    password,
    orgName,
  });

  if (!result.ok) {
    const params = new URLSearchParams({
      mode: "signup",
      signupError: result.code,
    });
    if (role) params.set("role", role);
    if (email) params.set("email", email);
    return NextResponse.redirect(new URL(`/sign-in?${params}`, origin), {
      status: 303,
    });
  }

  const { user } = result;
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
