import { NextResponse } from "next/server";

import { getRequestOrigin } from "@/lib/api-guards";
import { getSessionUser } from "@/lib/auth";
import { updateOfferStatus } from "@/lib/offers";
import type { OfferStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_CANDIDATE_STATUSES = new Set<OfferStatus>([
  "ACCEPTED",
  "DECLINED",
  "WITHDRAWN",
]);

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
    return new NextResponse("Only candidates can respond to offers.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const { id } = await params;
  const form = await request.formData();
  const rawStatus = String(form.get("status") ?? "").trim().toUpperCase() as OfferStatus;
  const versionId = String(form.get("version_id") ?? "").trim() || null;

  if (!ALLOWED_CANDIDATE_STATUSES.has(rawStatus)) {
    return NextResponse.redirect(
      new URL(`/app/offers/${id}?error=INVALID_TRANSITION`, origin),
      { status: 303 },
    );
  }

  const result = updateOfferStatus(user, {
    offerId: id,
    nextStatus: rawStatus,
    versionId,
  });

  if (!result.ok) {
    if (result.code === "NOT_FOUND" || result.code === "NOT_AUTHORIZED") {
      return new NextResponse(result.message, {
        status: result.code === "NOT_FOUND" ? 404 : 403,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return NextResponse.redirect(
      new URL(`/app/offers/${id}?error=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(
    new URL(`/app/offers/${id}?status=${encodeURIComponent(result.status)}`, origin),
    { status: 303 },
  );
}
