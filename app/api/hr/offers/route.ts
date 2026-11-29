import {
  plainError,
  redirectSeeOther,
  requireFormActor,
} from "@/lib/api-guards";
import { parseOfferForm } from "@/lib/offer-form";
import { issueOffer } from "@/lib/offers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guard = await requireFormActor(
    request,
    ["HR"],
    "Only a hiring-team account can issue offers.",
  );
  if (!guard.ok) return guard.response;

  const membership =
    guard.user.memberships.find((item) => item.is_authorized_issuer) ??
    guard.user.memberships[0];

  if (!membership) {
    return plainError("This account has no organization membership.", 403);
  }

  const form = await request.formData();
  const parsed = parseOfferForm(form, membership.org_id);
  if (!parsed.ok) {
    return redirectSeeOther(
      guard.origin,
      `/hr?error=${encodeURIComponent(parsed.code)}`,
    );
  }

  const result = issueOffer(guard.user, parsed.draft);
  if (!result.ok) {
    return redirectSeeOther(
      guard.origin,
      `/hr?error=${encodeURIComponent(result.code)}`,
    );
  }

  return redirectSeeOther(
    guard.origin,
    `/hr?issued=${encodeURIComponent(result.reference)}`,
  );
}
