import Link from "next/link";

import { getSessionUser } from "@/lib/auth";
import { homeFor, ROLE_LABELS } from "@/lib/types";

const DEMO_ACCOUNTS = [
  {
    role: "Candidate A",
    name: "Aisha Rahman",
    email: "aisha@demo.offertrust",
    note: "Holds OT-001 from Nexora Labs",
  },
  {
    role: "Candidate B",
    name: "Rohan Mehta",
    email: "rohan@demo.offertrust",
    note: "Privacy test account, no offers",
  },
  {
    role: "Company A HR",
    name: "Priya Menon",
    email: "hr@nexoralabs.example",
    note: "Nexora Labs, authorized issuer",
  },
  {
    role: "Company B recruiter",
    name: "Daniel Vaz",
    email: "hr@zephyrsystems.example",
    note: "Zephyr Systems, separate org",
  },
  {
    role: "Platform admin",
    name: "Mira Kapoor",
    email: "admin@offertrust.demo",
    note: "Organization approvals",
  },
  {
    role: "Placement coordinator",
    name: "Dev Sharma",
    email: "coordinator@offertrust.demo",
    note: "Campus placement cell",
  },
];

export default async function LandingPage() {
  const user = await getSessionUser();

  return (
    <div className="flex flex-col gap-16 sm:gap-20">
      <section className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        <div>
          <p className="ot-label flex items-center gap-2">
            <span className="inline-block h-px w-6 bg-line-strong" />
            Verified recruitment - demo build
          </p>
          <h1 className="mt-5 font-serif text-[44px] leading-[1.02] font-semibold tracking-tight sm:text-[62px]">
            Every offer,
            <br />
            on the record.
          </h1>
          <p className="mt-5 max-w-lg text-[15.5px] leading-relaxed text-muted">
            Candidates upload the letter they received. The issuing company
            checks the terms against the version it actually issued. Nothing is
            shared with another recruiter until the candidate says so.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-2.5">
            {user ? (
              <Link href={homeFor(user.platform_role)} className="ot-btn-primary">
                Continue as {ROLE_LABELS[user.platform_role]}
              </Link>
            ) : (
              <Link href="/sign-in" className="ot-btn-primary">
                Sign in to the demo
              </Link>
            )}
            <Link href="#accounts" className="ot-btn-ghost">
              See the six demo accounts
            </Link>
          </div>

          <dl className="mt-9 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-5">
            {[
              ["1", "official version"],
              ["2", "organizations"],
              ["0", "documents shared"],
            ].map(([value, label]) => (
              <div key={label}>
                <dt className="font-serif text-2xl leading-none font-semibold">
                  {value}
                </dt>
                <dd className="mt-1.5 text-[11.5px] leading-snug text-muted">
                  {label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* A static representation of the seeded record. Not a control. */}
        <div className="ot-card ot-grain relative overflow-hidden p-1.5">
          <div className="rounded-[14px] border border-line bg-surface p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="ot-label">Offer record</p>
                <p className="ot-mono mt-1.5 text-[15px] font-semibold">OT-001</p>
              </div>
              <span className="ot-pill-ok">
                <span className="size-1.5 rounded-full bg-verify" />
                Issued by company
              </span>
            </div>

            <dl className="mt-5 space-y-0">
              {[
                ["Issuer", "Nexora Labs"],
                ["Candidate", "Aisha Rahman"],
                ["Role", "Software Engineer (SDE-1)"],
                ["Version", "v1 - 12 Nov 2026"],
                ["Letter", "OT-001-v1.pdf - stored privately"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-4 border-b border-line py-2 last:border-b-0"
                >
                  <dt className="text-[12px] text-muted">{label}</dt>
                  <dd className="text-right text-[12.5px] font-medium">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-paper px-3 py-2.5">
              <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-muted" fill="none">
                <rect x="4.5" y="8.5" width="11" height="7.5" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
                <path d="M7 8.5V6.8a3 3 0 1 1 6 0v1.7" stroke="currentColor" strokeWidth="1.3" />
              </svg>
              <p className="text-[11.5px] leading-relaxed text-muted">
                Readable by Aisha and Nexora Labs HR only. A Zephyr Systems
                recruiter gets a <span className="font-medium text-ink">403</span>{" "}
                on the file itself - not just a hidden link.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              step: "01",
              title: "Private upload",
              body: "The letter lands in private storage. Only the candidate can open it.",
            },
            {
              step: "02",
              title: "Issuer check",
              body: "The company that issued the offer compares terms against its own record.",
            },
            {
              step: "03",
              title: "Consent-gated sharing",
              body: "Another recruiter sees only the fields and version the candidate releases.",
            },
          ].map((item) => (
            <article key={item.step} className="ot-card p-5">
              <p className="ot-mono text-[11px] text-muted">{item.step}</p>
              <h2 className="mt-2 text-[15px] font-semibold">{item.title}</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section id="accounts" className="scroll-mt-20">
        <div className="flex flex-col gap-2 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="ot-label">Demo access</p>
            <h2 className="mt-2 font-serif text-2xl font-semibold tracking-tight">
              Six accounts, one shared password
            </h2>
          </div>
          <p className="text-[12.5px] text-muted">
            All accounts use{" "}
            <code className="ot-mono rounded bg-neutral-soft px-1.5 py-0.5">
              demo1234
            </code>
          </p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DEMO_ACCOUNTS.map((account) => (
            <Link
              key={account.email}
              href={`/sign-in?email=${encodeURIComponent(account.email)}`}
              className="ot-card group flex flex-col gap-2 p-4 no-underline transition-colors hover:border-line-strong hover:bg-surface"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="ot-pill-neutral">{account.role}</span>
                <span className="text-[11px] text-muted opacity-0 transition-opacity group-hover:opacity-100">
                  Open →
                </span>
              </div>
              <p className="text-[14px] font-semibold">{account.name}</p>
              <p className="ot-mono text-[11.5px] break-all text-muted">
                {account.email}
              </p>
              <p className="text-[11.5px] text-muted">{account.note}</p>
            </Link>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3 text-[11.5px] text-muted">
          <span className="font-medium text-ink">Simulated for the demo</span>
          <span>Local SQLite database</span>
          <span>Files on local disk</span>
          <span>No email or SMS sent</span>
          <span>Fictional organizations</span>
        </div>
      </section>
    </div>
  );
}
