import Link from "next/link";
import { redirect } from "next/navigation";

import { FrontpageExperience } from "@/components/frontpage-experience";
import { LoginFooter } from "@/components/login-footer";
import { SignInForm, type TestAccount } from "@/components/sign-in-form";
import { findUserByEmail, getLastAccount, getSessionUser } from "@/lib/auth";
import { homeFor, type PlatformRole } from "@/lib/types";

export const metadata = {
  title: "Sign in - OfferTrust",
};

type Group = "candidate" | "hiring" | "staff";

const GROUPS: Record<
  Group,
  { label: string; blurb: string; accounts: TestAccount[] }
> = {
  candidate: {
    label: "Candidate",
    blurb: "See your offers, upload a letter, decide what a recruiter can see.",
    accounts: [
      {
        name: "Aisha Rahman",
        email: "aisha@demo.offertrust",
        note: "Holds OT-001 from Nexora Labs",
      },
      {
        name: "Rohan Mehta",
        email: "rohan@demo.offertrust",
        note: "Privacy test account, no offers",
      },
    ],
  },
  hiring: {
    label: "Hiring team",
    blurb: "Publish official offers, verify letters, review candidate records.",
    accounts: [
      {
        name: "Priya Menon",
        email: "hr@nexoralabs.example",
        note: "Nexora Labs - authorized issuer",
      },
      {
        name: "Daniel Vaz",
        email: "hr@zephyrsystems.example",
        note: "Zephyr Systems - read only",
      },
    ],
  },
  staff: {
    label: "Platform staff",
    blurb: "Approve organizations, review cases, monitor placements.",
    accounts: [
      {
        name: "Mira Kapoor",
        email: "admin@offertrust.demo",
        note: "Platform admin",
      },
      {
        name: "Dev Sharma",
        email: "coordinator@offertrust.demo",
        note: "Placement coordinator",
      },
    ],
  },
};

function groupForRole(role: PlatformRole): Group {
  if (role === "CANDIDATE") return "candidate";
  if (role === "HR") return "hiring";
  return "staff";
}

function asGroup(value: string | undefined): Group | null {
  return value === "candidate" || value === "hiring" || value === "staff"
    ? value
    : null;
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    error?: string;
    role?: string;
    mode?: string;
    signupError?: string;
  }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.platform_role));

  const params = await searchParams;
  const initialEmail = (params.email ?? "").trim();

  let group = asGroup(params.role);
  if (!group && initialEmail) {
    const account = findUserByEmail(initialEmail);
    if (account) group = groupForRole(account.platform_role);
  }

  const last = await getLastAccount();
  const lastGroup = last ? groupForRole(last.role) : null;

  if (!group) {
    return (
      <>
        <FrontpageExperience
          last={
            last && lastGroup
              ? {
                  name: last.name,
                  email: last.email,
                  roleLabel: GROUPS[lastGroup].label,
                  href: `/sign-in?role=${lastGroup}&email=${encodeURIComponent(last.email)}`,
                }
              : null
          }
          cards={(["candidate", "hiring"] as const).map((key) => ({
            key,
            label: GROUPS[key].label,
            blurb: GROUPS[key].blurb,
            href: `/sign-in?role=${key}`,
          }))}
        />
        <LoginFooter />
      </>
    );
  }

  const config = GROUPS[group];

  return (
    <div className="grid gap-10 pt-2 lg:grid-cols-[1fr_440px] lg:items-start lg:gap-16">
      <div className="max-w-lg">
        <p className="ot-label flex items-center gap-2">
          <span className="inline-block h-px w-6 bg-line-strong" />
          {config.label}
        </p>
        <h2 className="mt-5 font-serif text-[34px] leading-[1.08] font-semibold tracking-tight sm:text-[42px]">
          {group === "candidate" ? (
            <>
              Your offers.
              <br />
              Your decision.
            </>
          ) : group === "hiring" ? (
            <>
              Verify what
              <br />
              you actually issued.
            </>
          ) : (
            <>
              Keep the
              <br />
              system honest.
            </>
          )}
        </h2>
        <p className="mt-4 text-[14.5px] leading-relaxed text-muted">
          {group === "candidate"
            ? "Every offer you hold, the company that issued it, and exactly which details another recruiter is allowed to see."
            : group === "hiring"
              ? "Publish official offers from your organization, check a candidate's letter against your record, and see only what they release."
              : "Approve organizations before they can issue offers, investigate reported fraud, and keep placement reporting aggregate-only."}
        </p>

        <dl className="mt-8 space-y-0 border-t border-line">
          {[
            ["Session", "Server-side, revocable, remembered on this device"],
            ["Documents", "Private files, never publicly addressable"],
            ["Access", "Ownership and organization checked per request"],
            ["Notifications", "In-app only - no email or SMS"],
          ].map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
              <dt className="text-[12px] text-muted">{label}</dt>
              <dd className="text-right text-[12.5px] font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <Link href="/sign-in" className="ot-link mt-5 inline-block text-[12px]">
          ← Choose a different role
        </Link>
        <p className="mt-4 text-sm text-muted">
          Evaluating the prototype? <Link href="/demo" className="ot-link">Open the demo walkthrough and sample letters</Link>.
        </p>
      </div>

      <SignInForm
        group={group}
        groupLabel={config.label}
        initialEmail={initialEmail}
        hasError={params.error === "1"}
        initialMode={params.mode === "signup" ? "signup" : "signin"}
        signupError={params.signupError ?? null}
        accounts={config.accounts}
      />
    </div>
  );
}
