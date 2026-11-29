import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { submitFraudAppeal } from "@/lib/fraud";
import { homeFor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const origin = new URL(request.url).origin;
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 303 });
  }

  const { id } = await params;
  const form = await request.formData();
  const appealText = String(form.get("appeal_text") ?? "");

  const returnBase = homeFor(user.platform_role);
  const result = submitFraudAppeal(user, { reportId: id, appealText });

  if (!result.ok) {
    if (result.code === "NOT_AUTHORIZED" || result.code === "NOT_FOUND") {
      return new NextResponse(result.message, {
        status: result.code === "NOT_AUTHORIZED" ? 403 : 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return NextResponse.redirect(
      new URL(`${returnBase}?reportError=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(new URL(`${returnBase}?appealed=1`, origin), {
    status: 303,
  });
}
