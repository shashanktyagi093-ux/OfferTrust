import { redirectSeeOther, requireFormActor } from "@/lib/api-guards";
import { submitFraudReport } from "@/lib/fraud";
import { homeFor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guard = await requireFormActor(
    request,
    ["CANDIDATE", "HR", "COORDINATOR"],
    "Only candidates, HR, and coordinators can submit fraud reports.",
  );
  if (!guard.ok) return guard.response;

  const form = await request.formData();
  const returnBase = homeFor(guard.user.platform_role);
  const result = submitFraudReport(guard.user, {
    subjectLabel: String(form.get("subject_label") ?? ""),
    category: String(form.get("category") ?? "OTHER"),
    evidenceText: String(form.get("evidence_text") ?? ""),
    subjectEmail: String(form.get("subject_email") ?? "").trim() || null,
  });

  if (!result.ok) {
    return redirectSeeOther(
      guard.origin,
      `${returnBase}?reportError=${encodeURIComponent(result.code)}`,
    );
  }

  return redirectSeeOther(guard.origin, `${returnBase}?reported=1`);
}
