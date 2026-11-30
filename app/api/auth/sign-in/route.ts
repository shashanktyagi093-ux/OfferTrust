import { NextResponse } from "next/server";

import {
  getRequestOrigin,
  setAuthCookies,
} from "@/lib/api-guards";
import {
  authenticate,
  issueSession,
  REMEMBER_DAYS,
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
  const origin = getRequestOrigin(request);

  const user = authenticate(email, password);
  if (!user) {
    const params = new URLSearchParams({ error: "1" });
    if (requestedRole) params.set("role", requestedRole);
    if (email) params.set("email", email);
    return NextResponse.redirect(new URL(`/sign-in?${params}`, origin), {
      status: 303,
    });
  }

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
