import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { submitFraudReport } from "@/lib/fraud";
import { homeFor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 303 });
  }
  if (
    user.platform_role !== "CANDIDATE" &&
    user.platform_role !== "HR" &&
    user.platform_role !== "COORDINATOR"
  ) {
    return new NextResponse("Only candidates, HR, and coordinators can submit fraud reports.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const form = await request.formData();
  const subjectLabel = String(form.get("subject_label") ?? "");
  const category = String(form.get("category") ?? "OTHER");
  const evidenceText = String(form.get("evidence_text") ?? "");
  const subjectEmail = String(form.get("subject_email") ?? "").trim() || null;

  const returnBase = homeFor(user.platform_role);
  const result = submitFraudReport(user, {
    subjectLabel,
    category,
    evidenceText,
    subjectEmail,
  });

  if (!result.ok) {
    return NextResponse.redirect(
      new URL(`${returnBase}?reportError=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(new URL(`${returnBase}?reported=1`, origin), {
    status: 303,
  });
}
