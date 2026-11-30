import { NextResponse } from "next/server";

import { getRequestOrigin } from "@/lib/api-guards";
import { getSessionUser } from "@/lib/auth";
import { resolveFraudAppeal } from "@/lib/fraud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const origin = getRequestOrigin(request);
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 303 });
  }
  if (user.platform_role !== "ADMIN") {
    return new NextResponse("Only platform admins can resolve appeals.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const { id } = await params;
  const form = await request.formData();
  const outcome = String(form.get("outcome") ?? "").trim().toUpperCase() as
    | "LIFT_BLACKLIST"
    | "UPHOLD";
  const resolutionReason = String(form.get("resolution_reason") ?? "");

  const result = resolveFraudAppeal(user, {
    reportId: id,
    outcome: outcome === "LIFT_BLACKLIST" ? "LIFT_BLACKLIST" : "UPHOLD",
    resolutionReason,
  });

  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      return new NextResponse(result.message, { status: 404 });
    }
    return NextResponse.redirect(
      new URL(`/admin?fraudError=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(
    new URL(`/admin?appealResolved=${encodeURIComponent(outcome)}`, origin),
    { status: 303 },
  );
}
