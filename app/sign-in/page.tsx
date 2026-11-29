import { redirect } from "next/navigation";

import { SignInForm } from "@/components/sign-in-form";
import { getSessionUser } from "@/lib/auth";
import { homeFor } from "@/lib/types";

export const metadata = {
  title: "Sign in - OfferTrust",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.platform_role));

  const params = await searchParams;
  const initialEmail = (params.email ?? "").trim();

  return (
    <div className="grid gap-10 pt-2 lg:grid-cols-[1fr_440px] lg:items-start lg:gap-16">
      <div className="max-w-lg">
        <p className="ot-label flex items-center gap-2">
          <span className="inline-block h-px w-6 bg-line-strong" />
          Demo access
        </p>
        <h2 className="mt-5 font-serif text-[34px] leading-[1.08] font-semibold tracking-tight sm:text-[42px]">
          Three roles, one
          <br />
          access boundary.
        </h2>
        <p className="mt-4 text-[14.5px] leading-relaxed text-muted">
          Sign in as the candidate who holds OT-001, the HR user at the company
          that issued it, or the recruiter at a different company. The last one
          should not be able to open the letter - that is the point of Phase 1.
        </p>

        <dl className="mt-8 space-y-0 border-t border-line">
          {[
            ["Session", "Server-side session, HttpOnly cookie"],
            ["Storage", "Files under var/storage, outside public/"],
            ["Database", "Local SQLite at var/offertrust.db"],
            ["Email / SMS", "Not sent - in-app only"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-4 border-b border-line py-2.5"
            >
              <dt className="text-[12px] text-muted">{label}</dt>
              <dd className="text-right text-[12.5px] font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <SignInForm initialEmail={initialEmail} hasError={params.error === "1"} />
    </div>
  );
}
