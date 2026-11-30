import { NextResponse } from "next/server";

import { getRequestOrigin } from "@/lib/api-guards";
import { getSessionUser } from "@/lib/auth";
import {
  decideSubmissionVerification,
  type VerificationDecisionType,
} from "@/lib/verification";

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
  if (user.platform_role !== "HR") {
    return new NextResponse("Only hiring-team accounts can verify letters.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const membership =
    user.memberships.find((m) => m.org_role === "HR" || m.org_role === "ADMIN") ??
    user.memberships[0];
  if (!membership) {
    return new NextResponse("No organization membership.", { status: 403 });
  }

  const { id } = await params;
  const form = await request.formData();
  const decision = String(form.get("decision") ?? "").trim().toUpperCase() as VerificationDecisionType;
  const reason = String(form.get("reason") ?? "");

  const result = decideSubmissionVerification(user, {
    submissionId: id,
    orgId: membership.org_id,
    decision,
    reason,
  });

  if (!result.ok) {
    if (result.code === "NOT_AUTHORIZED" || result.code === "NOT_FOUND") {
      return new NextResponse(result.message, {
        status: result.code === "NOT_AUTHORIZED" ? 403 : 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return NextResponse.redirect(
      new URL(`/hr?verifyError=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(
    new URL(`/hr?verified=${encodeURIComponent(result.decision)}`, origin),
    { status: 303 },
  );
}
