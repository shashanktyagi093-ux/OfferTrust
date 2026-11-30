import { NextResponse } from "next/server";

import { getRequestOrigin } from "@/lib/api-guards";
import { getSessionUser } from "@/lib/auth";
import { grantOfferConsent } from "@/lib/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = getRequestOrigin(request);
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 303 });
  }
  if (user.platform_role !== "CANDIDATE") {
    return new NextResponse("Only candidates can grant sharing consent.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const form = await request.formData();
  const offerId = String(form.get("offer_id") ?? "").trim();
  const versionId = String(form.get("version_id") ?? "").trim();
  const recipientOrgId = String(form.get("recipient_org_id") ?? "").trim();
  const expiresInDays = Number(form.get("expires_in_days") ?? "7");
  const requestId = String(form.get("request_id") ?? "").trim() || null;
  const fields = form.getAll("fields").map((v) => String(v));

  const target = offerId ? `/app/offers/${offerId}` : "/app";

  const result = grantOfferConsent(user, {
    offerId,
    versionId,
    recipientOrgId,
    fields,
    expiresInDays,
    requestId,
  });

  if (!result.ok) {
    return NextResponse.redirect(
      new URL(`${target}?consentError=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(new URL(`${target}?consentGranted=1`, origin), {
    status: 303,
  });
}
