import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/auth";
import { homeFor } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * The root path is the product entrance: signed-in users go to their
 * workspace, everyone else lands on the introduction + sign-in page.
 */
export default async function RootPage() {
  const user = await getSessionUser();
  redirect(user ? homeFor(user.platform_role) : "/sign-in");
}
