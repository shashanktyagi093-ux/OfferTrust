import { NextResponse } from "next/server";

import { getSessionUser, primaryMembership } from "@/lib/auth";
import { requestOfferAccess } from "@/lib/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 303 });
  }
  if (user.platform_role !== "HR") {
    return new NextResponse("Only hiring-team accounts can request offer access.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const membership = primaryMembership(user);
  if (!membership) {
    return new NextResponse("No organization membership.", { status: 403 });
  }

  const form = await request.formData();
  const candidateEmail = String(form.get("candidate_email") ?? "");
  const purpose = String(form.get("purpose") ?? "");

  const result = requestOfferAccess(user, {
    requesterOrgId: membership.org_id,
    candidateEmail,
    purpose,
  });

  if (!result.ok) {
    return NextResponse.redirect(
      new URL(`/hr?accessError=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(new URL("/hr?accessRequested=1", origin), {
    status: 303,
  });
}
