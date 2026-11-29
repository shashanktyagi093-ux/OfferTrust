import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { createCandidateSubmission } from "@/lib/submissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 303 });
  }
  if (user.platform_role !== "CANDIDATE") {
    return new NextResponse("Only candidates can upload offer letters.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.redirect(
      new URL("/app?error=INVALID_FILE", origin),
      { status: 303 },
    );
  }

  const file = form.get("file");
  const claimedCompany = String(form.get("claimed_company") ?? "");
  const claimedReference = String(form.get("claimed_reference") ?? "").trim() || null;
  const claimedRoleTitle = String(form.get("claimed_role_title") ?? "").trim() || null;
  const offerId = String(form.get("offer_id") ?? "").trim() || null;

  const redirectTarget = offerId ? `/app/offers/${offerId}` : "/app";

  if (!(file instanceof File)) {
    return NextResponse.redirect(
      new URL(`${redirectTarget}?error=INVALID_FILE`, origin),
      { status: 303 },
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = Buffer.from(arrayBuffer);

  try {
    const result = await createCandidateSubmission(user, {
      claimedCompany,
      claimedReference,
      claimedRoleTitle,
      offerId,
      filename: file.name,
      mime: file.type,
      bytes,
    });

    if (!result.ok) {
      return NextResponse.redirect(
        new URL(`${redirectTarget}?error=${encodeURIComponent(result.code)}`, origin),
        { status: 303 },
      );
    }

    return NextResponse.redirect(
      new URL(`${redirectTarget}?uploaded=1`, origin),
      { status: 303 },
    );
  } catch {
    return NextResponse.redirect(
      new URL(`${redirectTarget}?error=UPLOAD_FAILED`, origin),
      { status: 303 },
    );
  }
}
