import Link from "next/link";

import { PageHeader, SectionTitle, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listOrganizations, platformStats } from "@/lib/queries";
import { listCompensationBenchmarks, MIN_GROUP_SIZE } from "@/lib/transparency";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Placement cell - OfferTrust",
};

export default async function CoordinatorHome() {
  const user = await requireUser(["COORDINATOR"]);
  const organizations = listOrganizations();
  const stats = platformStats();
  const benchmarks = listCompensationBenchmarks();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Placement coordinator"
        title={`Placement overview`}
        description="Organization-level totals only. Candidate names, salaries and letters are not part of this view - aggregate compensation bands arrive in Phase 6."
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Approved companies" value={stats.approvedOrganizations} hint="Cleared to issue" />
        <Stat label="Offer records" value={stats.offers} hint="Across all companies" />
        <Stat label="Candidates" value={stats.candidates} hint="Registered in the demo" />
        <Stat label="Pending companies" value={stats.pendingOrganizations} hint="Awaiting approval" />
      </div>

      <section>
        <SectionTitle
          title="Participating organizations"
          hint="No candidate-level rows"
        />
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="hidden grid-cols-[1.6fr_repeat(3,0.6fr)] gap-4 border-b border-line bg-paper/70 px-4 py-2.5 text-[10.5px] tracking-wide text-muted uppercase sm:grid">
            <span>Organization</span>
            <span className="text-right">Offers</span>
            <span className="text-right">Issuers</span>
            <span className="text-right">Status</span>
          </div>
          <ul>
            {organizations.map((organization) => (
              <li
                key={organization.id}
                className="grid gap-2 border-b border-line px-4 py-3 last:border-b-0 sm:grid-cols-[1.6fr_repeat(3,0.6fr)] sm:items-center sm:gap-4"
              >
                <div>
                  <p className="text-[13px] font-medium">{organization.name}</p>
                  <p className="ot-mono text-[10.5px] text-muted">
                    {organization.slug}
                  </p>
                </div>
                <p className="text-[12.5px] sm:text-right">
                  <span className="text-muted sm:hidden">Offers: </span>
                  {organization.offer_count}
                </p>
                <p className="text-[12.5px] sm:text-right">
                  <span className="text-muted sm:hidden">Issuers: </span>
                  {organization.issuer_count}
                </p>
                <p className="sm:text-right">
                  <span
                    className={
                      organization.approval_status === "APPROVED"
                        ? "ot-pill-ok"
                        : organization.approval_status === "PENDING"
                          ? "ot-pill-warn"
                          : "ot-pill-neutral"
                    }
                  >
                    {organization.approval_status}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="ot-card flex flex-wrap items-center justify-between gap-3 bg-paper/70 p-4 text-[12.5px] leading-relaxed text-muted">
        <span>
          Signed in as {user.name}. Aggregate benchmarks ({benchmarks.length} role
          group{benchmarks.length === 1 ? "" : "s"}, min group size{" "}
          {MIN_GROUP_SIZE}) never expose individual offer letters.
        </span>
        <Link href="/transparency" className="ot-link text-ink">
          Open package benchmarks →
        </Link>
      </div>
    </div>
  );
}
