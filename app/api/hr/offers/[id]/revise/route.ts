import { NextResponse } from "next/server";

import { getRequestOrigin } from "@/lib/api-guards";
import { getSessionUser } from "@/lib/auth";
import { parseRupeesToPaise } from "@/lib/money";
import { getOfferDetail, publishOfferRevision } from "@/lib/offers";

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
  if (user.platform_role !== "HR") {
    return new NextResponse("Only hiring-team accounts can publish revisions.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const { id } = await params;
  const existing = getOfferDetail(id);
  if (!existing) {
    return new NextResponse("Offer not found.", { status: 404 });
  }

  const current =
    existing.versions.find((v) => v.id === existing.current_version_id) ??
    existing.versions.at(-1);
  if (!current) {
    return new NextResponse("No base version found.", { status: 404 });
  }

  const form = await request.formData();
  const roleTitle = String(form.get("role_title") ?? current.role_title).trim() || current.role_title;
  const location = String(form.get("location") ?? current.location ?? "").trim() || null;
  const joiningDate = String(form.get("joining_date") ?? current.joining_date).trim();

  const fixedRaw = String(form.get("fixed_pay") ?? "").trim();
  const variableRaw = String(form.get("variable_pay") ?? "").trim();
  const bonusRaw = String(form.get("joining_bonus") ?? "").trim();
  const equityRaw = String(form.get("equity_value") ?? "").trim();

  const fixedPayPaise = fixedRaw ? parseRupeesToPaise(fixedRaw) : current.fixed_pay_paise;
  const variablePayPaise = variableRaw ? parseRupeesToPaise(variableRaw) : current.variable_pay_paise;
  const joiningBonusPaise = bonusRaw ? parseRupeesToPaise(bonusRaw) : current.joining_bonus_paise;
  const equityValuePaise = equityRaw ? parseRupeesToPaise(equityRaw) : current.equity_value_paise;

  if (
    fixedPayPaise === null ||
    variablePayPaise === null ||
    joiningBonusPaise === null ||
    equityValuePaise === null
  ) {
    return NextResponse.redirect(
      new URL(`/hr/offers/${id}?error=INVALID_AMOUNT`, origin),
      { status: 303 },
    );
  }

  const result = publishOfferRevision(user, {
    offerId: id,
    roleTitle,
    level: current.level,
    location,
    employmentType: current.employment_type,
    currency: current.currency,
    payPeriod: current.pay_period,
    fixedPayPaise,
    variablePayPaise,
    joiningBonusPaise,
    equityValuePaise,
    joiningDate,
  });

  if (!result.ok) {
    if (result.code === "NOT_AUTHORIZED" || result.code === "NOT_FOUND") {
      return new NextResponse(result.message, {
        status: result.code === "NOT_AUTHORIZED" ? 403 : 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return NextResponse.redirect(
      new URL(`/hr/offers/${id}?error=${encodeURIComponent(result.code)}`, origin),
      { status: 303 },
    );
  }

  return NextResponse.redirect(
    new URL(`/hr/offers/${id}?revised=v${result.versionNo}`, origin),
    { status: 303 },
  );
}
