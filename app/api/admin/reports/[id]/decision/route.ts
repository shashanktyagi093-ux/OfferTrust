import { NextResponse } from "next/server";

import { getRequestOrigin } from "@/lib/api-guards";
import { getSessionUser } from "@/lib/auth";
import { decideFraudReport } from "@/lib/fraud";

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
    return new NextResponse("Only platform admins can decide fraud reports.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const { id } = await params;
  const form = await request.formData();
  const decision = String(form.get("decision") ?? "").trim().toUpperCase() as
    | "UNDER_REVIEW"
    | "CONFIRMED_BLACKLISTED"
    | "DISMISSED";
  const reason = String(form.get("reason") ?? "");

  const result = decideFraudReport(user, { reportId: id, decision, reason });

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
    new URL(`/admin?fraudDecision=${encodeURIComponent(decision)}`, origin),
    { status: 303 },
  );
}
