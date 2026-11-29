import { NextResponse } from "next/server";

import { getSessionUser, primaryMembership } from "@/lib/auth";
import { explainSubmissionDiscrepancy } from "@/lib/gemini-explainer";
import { listOrgVerificationQueue } from "@/lib/verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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

  const { id } = await params;
  const item = listOrgVerificationQueue(membership.org_id).find(
    (row) => row.id === id,
  );
  if (!item) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const result = await explainSubmissionDiscrepancy({
    reference: item.claimed_reference,
    orgName: membership.org_name,
    discrepancies: item.discrepancies,
    assessment: item.assessment,
    isDuplicate: item.is_duplicate === 1,
  });

  return NextResponse.json(result);
}
