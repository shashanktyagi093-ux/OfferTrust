import { NextResponse } from "next/server";

import { getRequestOrigin } from "@/lib/api-guards";
import { getSessionUser } from "@/lib/auth";
import { revokeConsentGrant } from "@/lib/consent";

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
  if (user.platform_role !== "CANDIDATE") {
    return new NextResponse("Only candidates can revoke sharing consent.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const { id } = await params;
  const result = revokeConsentGrant(user, id);

  if (!result.ok) {
    return new NextResponse(result.message, {
      status: result.code === "NOT_FOUND" ? 404 : 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  return NextResponse.redirect(
    new URL(`/app/offers/${result.offerId}?consentRevoked=1`, origin),
    { status: 303 },
  );
}
