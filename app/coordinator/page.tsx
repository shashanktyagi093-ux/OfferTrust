import Link from "next/link";

import { BlacklistBanner } from "@/components/blacklist-banner";
import { FraudReportSection } from "@/components/fraud-report-section";
import { PageHeader, SectionTitle, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import {
  getActiveBlacklistForUser,
  listFraudReportsForReporter,
} from "@/lib/fraud";
import { listOrganizations, platformStats } from "@/lib/queries";
import {
  getTransparencyAnalytics,
  listCompensationBenchmarks,
  MIN_GROUP_SIZE,
} from "@/lib/transparency";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Placement cell - OfferTrust",
};

export default async function CoordinatorHome({
  searchParams,
}: {
  searchParams: Promise<{
    reported?: string;
    appealed?: string;
    reportError?: string;
  }>;
}) {
  const user = await requireUser(["COORDINATOR"]);
  const params = await searchParams;
  const organizations = listOrganizations();
  const stats = platformStats();
  const benchmarks = listCompensationBenchmarks();
  const analytics = getTransparencyAnalytics();
  const blacklistEntries = getActiveBlacklistForUser(user);
  const fraudReports = listFraudReportsForReporter(user.id);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Placement coordinator"
        title={`Placement overview`}
        description="Organization-level totals and privacy-preserving placement velocity only. Candidate names, emails, and individual letters are never exposed here."
      />

      <BlacklistBanner entries={blacklistEntries} />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Approved companies" value={stats.approvedOrganizations} hint="Cleared to issue" />
        <Stat label="Offer records" value={stats.offers} hint="Across all companies" />
        <Stat label="Candidates" value={stats.candidates} hint="Registered in the demo" />
        <Stat label="Pending companies" value={stats.pendingOrganizations} hint="Awaiting approval" />
      </div>

      <section className="space-y-3">
        <SectionTitle
          title="Placement & fraud macro-analytics"
          hint="No candidate PII · aggregate verification and integrity metrics"
        />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat
            label="Overall avg CTC"
            value={analytics.overallAvgCtc ?? "Suppressed"}
            hint={`Min cohort size ${MIN_GROUP_SIZE}`}
          />
          <Stat
            label="Turnaround decided"
            value={`${analytics.fraudStats.verificationCompletionPct}%`}
            hint={`${analytics.verificationHealth.verified} verified · ${analytics.verificationHealth.pending} pending`}
          />
          <Stat
            label="Fraud catch rate"
            value={`${analytics.fraudStats.fraudCatchRatePct}%`}
            hint={`${analytics.verificationHealth.rejected} rejected · ${analytics.verificationHealth.duplicates} duplicates`}
          />
          <Stat
            label="Integrity reports"
            value={analytics.fraudStats.totalReports}
            hint={`${analytics.fraudStats.blacklistedCount} active blacklist entries`}
          />
        </div>
      </section>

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

      <FraudReportSection
        reports={fraudReports}
        reportedFlag={params.reported === "1"}
        appealedFlag={params.appealed === "1"}
        reportError={params.reportError}
      />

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
