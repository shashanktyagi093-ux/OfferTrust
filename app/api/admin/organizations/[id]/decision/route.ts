import { NextResponse } from "next/server";

import { getRequestOrigin } from "@/lib/api-guards";
import { getSessionUser } from "@/lib/auth";
import { decideOrganization, type OrgDecision } from "@/lib/offers";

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
    return new NextResponse("Only a platform admin can decide on organizations.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const { id } = await params;
  const form = await request.formData();
  const decision = String(form.get("decision") ?? "") as OrgDecision;
  const reason = String(form.get("reason") ?? "");

  if (decision !== "APPROVED" && decision !== "SUSPENDED") {
    return NextResponse.redirect(
      new URL(`/admin?error=INVALID_DECISION`, origin),
      { status: 303 },
    );
  }

  const result = decideOrganization(user, id, decision, reason);

  if (!result.ok) {
    return NextResponse.redirect(
      new URL(`/admin?error=${encodeURIComponent(result.code ?? "FAILED")}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(
    new URL(`/admin?decision=${decision.toLowerCase()}`, origin),
    { status: 303 },
  );
}
