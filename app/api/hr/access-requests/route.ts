import { primaryMembership } from "@/lib/auth";
import {
  plainError,
  redirectSeeOther,
  requireFormActor,
} from "@/lib/api-guards";
import { requestOfferAccess } from "@/lib/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guard = await requireFormActor(
    request,
    ["HR"],
    "Only hiring-team accounts can request offer access.",
  );
  if (!guard.ok) return guard.response;

  const membership = primaryMembership(guard.user);
  if (!membership) {
    return plainError("No organization membership.", 403);
  }

  const form = await request.formData();
  const result = requestOfferAccess(guard.user, {
    requesterOrgId: membership.org_id,
    candidateEmail: String(form.get("candidate_email") ?? ""),
    purpose: String(form.get("purpose") ?? ""),
  });

  if (!result.ok) {
    return redirectSeeOther(
      guard.origin,
      `/hr?accessError=${encodeURIComponent(result.code)}`,
    );
  }

  return redirectSeeOther(guard.origin, "/hr?accessRequested=1");
}
