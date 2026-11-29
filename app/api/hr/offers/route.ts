import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { parseOfferForm } from "@/lib/offer-form";
import { issueOffer } from "@/lib/offers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 303 });
  }
  if (user.platform_role !== "HR") {
    return new NextResponse("Only a hiring-team account can issue offers.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const membership =
    user.memberships.find((item) => item.is_authorized_issuer) ??
    user.memberships[0];

  if (!membership) {
    return new NextResponse("This account has no organization membership.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const form = await request.formData();
  const parsed = parseOfferForm(form, membership.org_id);

  if (!parsed.ok) {
    return NextResponse.redirect(
      new URL(`/hr?error=${encodeURIComponent(parsed.code)}`, origin),
      { status: 303 },
    );
  }

  const result = issueOffer(user, parsed.draft);

  if (!result.ok) {
    return NextResponse.redirect(
      new URL(`/hr?error=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(
    new URL(`/hr?issued=${encodeURIComponent(result.reference)}`, origin),
    { status: 303 },
  );
}
