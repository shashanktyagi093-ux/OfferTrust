import { NextResponse } from "next/server";

import { verifyConsentReceiptToken } from "@/lib/receipts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!token.trim()) {
    return NextResponse.json(
      { ok: false, code: "MALFORMED", message: "Missing token parameter." },
      { status: 400 },
    );
  }

  const result = verifyConsentReceiptToken(token);
  if (!result.ok) {
    const status =
      result.code === "INVALID_SIGNATURE" || result.code === "MALFORMED"
        ? 400
        : result.code === "REVOKED" || result.code === "EXPIRED"
          ? 403
          : 404;
    return NextResponse.json(result, { status });
  }

  return NextResponse.json(result);
}
