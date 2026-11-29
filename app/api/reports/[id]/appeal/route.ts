import {
  plainError,
  redirectSeeOther,
  requireFormActor,
} from "@/lib/api-guards";
import { submitFraudAppeal } from "@/lib/fraud";
import { homeFor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireFormActor(
    request,
    ["CANDIDATE", "HR", "COORDINATOR"],
    "You are not authorized to appeal reports.",
  );
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const form = await request.formData();
  const returnBase = homeFor(guard.user.platform_role);
  const result = submitFraudAppeal(guard.user, {
    reportId: id,
    appealText: String(form.get("appeal_text") ?? ""),
  });

  if (!result.ok) {
    if (result.code === "NOT_AUTHORIZED" || result.code === "NOT_FOUND") {
      return plainError(
        result.message,
        result.code === "NOT_AUTHORIZED" ? 403 : 404,
      );
    }
    return redirectSeeOther(
      guard.origin,
      `${returnBase}?reportError=${encodeURIComponent(result.code)}`,
    );
  }

  return redirectSeeOther(guard.origin, `${returnBase}?appealed=1`);
}
