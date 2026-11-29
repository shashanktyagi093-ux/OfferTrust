import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/queries";
import { homeFor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", origin), { status: 303 });
  }

  const form = await request.formData();
  const id = String(form.get("id") ?? "").trim();
  const returnTo = String(form.get("return_to") ?? "").trim();
  const safeReturnTo =
    returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : homeFor(user.platform_role);

  if (id === "all") {
    markAllNotificationsRead(user.id);
  } else if (id) {
    markNotificationRead(user.id, id);
  }

  return NextResponse.redirect(new URL(safeReturnTo, origin), { status: 303 });
}
