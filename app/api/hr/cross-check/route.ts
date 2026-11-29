import { NextResponse } from "next/server";

import { getSessionUser, primaryMembership } from "@/lib/auth";
import { checkCandidateCrossOffer } from "@/lib/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  if (user.platform_role !== "HR") {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const membership = primaryMembership(user);
  if (!membership) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const email = new URL(request.url).searchParams.get("email") ?? "";
  if (!email.trim()) {
    return NextResponse.json({ error: "MISSING_EMAIL" }, { status: 400 });
  }

  return NextResponse.json(checkCandidateCrossOffer(membership.org_id, email));
}
