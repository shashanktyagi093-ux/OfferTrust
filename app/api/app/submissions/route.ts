import { redirectSeeOther, requireFormActor } from "@/lib/api-guards";
import { createCandidateSubmission } from "@/lib/submissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guard = await requireFormActor(
    request,
    ["CANDIDATE"],
    "Only candidates can upload offer letters.",
  );
  if (!guard.ok) return guard.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return redirectSeeOther(guard.origin, "/app?error=INVALID_FILE");
  }

  const file = form.get("file");
  const offerId = String(form.get("offer_id") ?? "").trim() || null;
  const redirectTarget = offerId ? `/app/offers/${offerId}` : "/app";

  if (!(file instanceof File)) {
    return redirectSeeOther(guard.origin, `${redirectTarget}?error=INVALID_FILE`);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  try {
    const result = await createCandidateSubmission(guard.user, {
      claimedCompany: String(form.get("claimed_company") ?? ""),
      claimedReference: String(form.get("claimed_reference") ?? "").trim() || null,
      claimedRoleTitle: String(form.get("claimed_role_title") ?? "").trim() || null,
      offerId,
      filename: file.name,
      mime: file.type,
      bytes,
    });

    if (!result.ok) {
      return redirectSeeOther(
        guard.origin,
        `${redirectTarget}?error=${encodeURIComponent(result.code)}`,
      );
    }

    return redirectSeeOther(guard.origin, `${redirectTarget}?uploaded=1`);
  } catch {
    return redirectSeeOther(guard.origin, `${redirectTarget}?error=UPLOAD_FAILED`);
  }
}
