import Link from "next/link";

import { getSessionUser } from "@/lib/auth";
import { DEMO_SAMPLES } from "@/lib/demo-samples";
import { homeFor } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Try the demo - OfferTrust" };

const accounts = [
  { name: "Priya · Issuing HR", email: "hr@nexoralabs.example", group: "hiring", purpose: "Publish and review Nexora's official offers." },
  { name: "Aisha · Candidate", email: "aisha@demo.offertrust", group: "candidate", purpose: "Upload a letter and choose which fields to share." },
  { name: "Daniel · Recruiter", email: "hr@zephyrsystems.example", group: "hiring", purpose: "See only the fields Aisha authorizes and run cross-checks." },
  { name: "Dev · Coordinator", email: "coordinator@offertrust.demo", group: "staff", purpose: "Monitor placement macro-analytics and fraud catch rates." },
  { name: "Mira · Admin", email: "admin@offertrust.demo", group: "staff", purpose: "Review organizations, fraud reports and appeals." },
];

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ populated?: string }>;
}) {
  const user = await getSessionUser();
  const params = await searchParams;
  return (
    <div className="mx-auto max-w-4xl space-y-9">
      <header className="max-w-2xl">
        <p className="ot-label">Interactive walkthrough</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Same CTC. Different promise.</h1>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Both letters say INR 12 lakh. One promises INR 10 lakh fixed and up to
          INR 2 lakh variable. The altered copy makes the full amount fixed.
          Upload both, inspect the evidence, then try a genuine revision and private sharing.
        </p>
        <p className="mt-3 text-sm text-muted">All people, companies and downloadable letters in this walkthrough are fictional.</p>
      </header>

      <section className="ot-card flex flex-wrap items-center justify-between gap-4 border-line-strong bg-paper/80 p-5">
        <div className="max-w-xl">
          <p className="ot-label">One-click campus showcase</p>
          <p className="mt-1 text-sm text-muted">
            Idempotently pre-populate OT-001 (v1 &amp; v2), OT-002 benchmark
            cohort, authentic + altered candidate uploads, a Zephyr cross-offer
            request, and a pending fraud report.
          </p>
        </div>
        <form action="/api/demo/populate" method="post">
          <button type="submit" className="ot-btn-primary">
            Load Full Campus Demo Scenario →
          </button>
        </form>
      </section>

      {params.populated === "1" ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-sm text-verify"
        >
          Full campus demo scenario populated. Use any 1-click sign-in button
          below to explore each role immediately.
        </div>
      ) : null}

      <section aria-labelledby="demo-accounts" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="demo-accounts" className="font-serif text-2xl font-semibold">Choose a perspective</h2>
          <p className="text-sm text-muted">Demo password <code className="rounded bg-neutral-soft px-2 py-1">demo1234</code></p>
        </div>
        {user ? (
          <div className="ot-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <p>Signed in as <strong>{user.name}</strong>.</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href={homeFor(user.platform_role)} className="ot-btn-primary">Open workspace</Link>
              <form action="/api/auth/sign-out" method="post"><button className="ot-btn-ghost" type="submit">Sign out to switch roles</button></form>
            </div>
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {accounts.map((account) => (
            <article className="ot-card flex flex-col items-start gap-2 p-4" key={account.email}>
              <h3 className="font-medium">{account.name}</h3>
              <p className="text-sm text-muted">{account.purpose}</p>
              <p className="ot-mono break-all text-xs text-muted">{account.email}</p>
              <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
                <form action="/api/auth/sign-in" method="post">
                  <input type="hidden" name="email" value={account.email} />
                  <input type="hidden" name="password" value="demo1234" />
                  <button type="submit" className="ot-btn-secondary py-1.5 text-xs">
                    1-click sign in →
                  </button>
                </form>
                {!user ? (
                  <Link
                    className="ot-link text-xs"
                    href={`/sign-in?role=${account.group}&email=${encodeURIComponent(account.email)}`}
                  >
                    Continue to sign in →
                  </Link>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="sample-letters" className="space-y-4">
        <h2 id="sample-letters" className="scroll-mt-24 font-serif text-2xl font-semibold">Sample letters</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {DEMO_SAMPLES.map((sample) => (
            <article className="ot-card flex flex-col items-start gap-3 p-4" key={sample.id}>
              <h3 className="font-medium">{sample.title}</h3>
              <p className="text-sm leading-relaxed text-muted">{sample.detail}</p>
              <p className="text-sm leading-relaxed">{sample.outcome}</p>
              <a className="ot-link mt-auto pt-1 text-sm" href={`/api/demo/samples/${sample.id}`} download={sample.filename}>Download PDF →</a>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="demo-flow">
        <h2 id="demo-flow" className="font-serif text-2xl font-semibold">Follow one offer through the workflow</h2>
        <ol className="mt-5 list-decimal space-y-5 pl-6 marker:text-muted">
          <li className="pl-2"><h3 className="font-medium">Priya publishes the official offer</h3><p className="mt-1 text-sm leading-relaxed text-muted">In the hiring workspace, publish the prefilled OT-001 v1 for Aisha with INR 10,00,000 fixed, INR 2,00,000 variable and 1 February 2027 joining. If OT-001 already exists, open its record and check its current version.</p></li>
          <li className="pl-2"><h3 className="font-medium">Aisha uploads the original and altered letters</h3><p className="mt-1 text-sm leading-relaxed text-muted">In My Offers, choose Nexora Labs and reference OT-001 when uploading each sample. Re-upload the same original file to exercise duplicate detection. The missing-annexure sample tests incomplete evidence.</p></li>
          <li className="pl-2"><h3 className="font-medium">Priya reviews the source evidence</h3><p className="mt-1 text-sm leading-relaxed text-muted">Open the candidate letter verification queue. Compare the fixed and variable pay against the issuer record, inspect source excerpts, then record a decision and reason. Check the provider label to see which extraction path ran.</p></li>
          <li className="pl-2"><h3 className="font-medium">Priya publishes an official revision</h3><p className="mt-1 text-sm leading-relaxed text-muted">Open the OT-001 record and publish a revision changing joining to 15 February 2027. Inspect the timeline. Upload the revision sample as Aisha, then inspect the original again to check how the earlier version is identified.</p></li>
          <li className="pl-2"><h3 className="font-medium">Aisha shares selected terms with Daniel</h3><p className="mt-1 text-sm leading-relaxed text-muted">On the offer detail page, select Zephyr Systems, a version and fixed pay only. Read the recipient preview and grant access. Sign in as Daniel to inspect the shared offer. Return as Aisha, revoke access, then refresh Daniel&apos;s workspace.</p></li>
          <li className="pl-2"><h3 className="font-medium">Mira reviews a report and appeal</h3><p className="mt-1 text-sm leading-relaxed text-muted">As Aisha, report the altered letter with a clear reason. Open the admin case queue as Mira, record an evidence-based decision, then exercise the appeal workflow from the reporting account.</p></li>
        </ol>
      </section>
      <aside className="border-t border-line pt-5 text-sm leading-relaxed text-muted">
        Sign out before changing roles. Each account uses the same authentication and permissions as the normal app. Downloading a sample creates a file for your test. Issuing, reviewing and sharing happen through the signed-in workflows above.
      </aside>
    </div>
  );
}
