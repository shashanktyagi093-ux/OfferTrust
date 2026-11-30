import { NextResponse } from "next/server";

import {
  getRequestOrigin,
  setAuthCookies,
} from "@/lib/api-guards";
import {
  issueSession,
  registerUser,
  REMEMBER_DAYS,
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
  const origin = getRequestOrigin(request);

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
  const session = issueSession(user.id, remember ? REMEMBER_DAYS : undefined);
  const response = NextResponse.redirect(
    new URL(homeFor(user.platform_role), origin),
    { status: 303 },
  );

  setAuthCookies(response, request, session, {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.platform_role,
  });

  return response;
}
