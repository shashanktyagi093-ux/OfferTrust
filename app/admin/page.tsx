import { AdminFraudQueue } from "@/components/admin/admin-fraud-queue";
import { AuditChainVerifier } from "@/components/audit-chain-verifier";
import { PageHeader, SectionTitle, Stat, StatusBanner } from "@/components/ui";
import { verifyAuditChain } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listBlacklistEntries, listFraudReportsForAdmin } from "@/lib/fraud";
import { getLatestApproval, listOrganizations, platformStats } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Platform admin - OfferTrust",
};

function approvalPill(status: string) {
  if (status === "APPROVED") return "ot-pill-ok";
  if (status === "PENDING") return "ot-pill-warn";
  return "ot-pill-neutral";
}

const DECISION_ERRORS: Record<string, string> = {
  INVALID_DECISION: "Choose approve or suspend.",
  INVALID_REASON: "Record a reason of at least 10 characters.",
  ORG_NOT_FOUND: "That organization no longer exists.",
  UNCHANGED: "The organization is already in that state.",
};

export default async function AdminHome({
  searchParams,
}: {
  searchParams: Promise<{
    decision?: string;
    error?: string;
    fraudDecision?: string;
    appealResolved?: string;
    fraudError?: string;
  }>;
}) {
  await requireUser(["ADMIN"]);
  const params = await searchParams;
  const organizations = listOrganizations();
  const stats = platformStats();
  const fraudReports = listFraudReportsForAdmin();
  const blacklist = listBlacklistEntries();
  const auditCheck = verifyAuditChain(getDb());

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Platform admin"
        title="Organization registry"
        description="Approval is the gate that lets an organization issue offers at all. Every decision records who decided, when, and why."
      />

      {params.decision ? (
        <StatusBanner tone="ok">
          Decision recorded: <span className="font-medium">{params.decision}</span>.
          The organization&apos;s members were notified and the audit chain has a
          new entry.
        </StatusBanner>
      ) : null}

      {params.error ? (
        <StatusBanner tone="warn">
          {DECISION_ERRORS[params.error] ??
            "The decision could not be recorded. Try again."}
        </StatusBanner>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Organizations" value={stats.organizations} hint={`${stats.approvedOrganizations} approved`} />
        <Stat label="Pending approvals" value={stats.pendingOrganizations} hint="Awaiting a decision" />
        <Stat label="Offer records" value={stats.offers} hint="Issuer-confirmed" />
        <Stat label="Private documents" value={stats.documents} hint="Not publicly reachable" />
      </div>

      <AuditChainVerifier
        initialValid={auditCheck.valid}
        initialEntries={auditCheck.entries}
      />

      <section>
        <SectionTitle title="Organizations" hint="Pending first, then approved" />

        <div className="space-y-2.5">
          {organizations.map((organization) => {
            const latest = getLatestApproval(organization.id);

            return (
              <article key={organization.id} className="ot-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-[15px] font-semibold">{organization.name}</h3>
                      <span className={approvalPill(organization.approval_status)}>
                        {organization.approval_status}
                      </span>
                    </div>
                    <p className="ot-mono mt-1 text-[11px] text-muted">
                      {organization.slug} ·{" "}
                      {organization.website?.replace("https://", "") ?? "no website"}
                    </p>
                  </div>

                  <dl className="flex gap-5 text-right">
                    {[
                      ["Members", organization.member_count],
                      ["Issuers", organization.issuer_count],
                      ["Offers", organization.offer_count],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-[10.5px] tracking-wide text-muted uppercase">
                          {label}
                        </dt>
                        <dd className="font-serif text-lg leading-tight font-semibold">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {latest ? (
                  <p className="mt-3 border-t border-line pt-3 text-[11.5px] text-muted">
                    Last decision:{" "}
                    <span className="font-medium text-ink">
                      {latest.decision.toLowerCase()}
                    </span>{" "}
                    by {latest.decided_by_name} · {formatDateTime(latest.created_at)} — “
                    {latest.reason}”
                  </p>
                ) : (
                  <p className="mt-3 border-t border-line pt-3 text-[11.5px] text-muted">
                    No decision recorded yet.
                  </p>
                )}

                <details className="mt-2">
                  <summary className="cursor-pointer text-[12px] font-medium text-muted marker:hidden hover:text-ink">
                    {organization.approval_status === "APPROVED"
                      ? "Suspend this organization"
                      : "Record a decision"}
                  </summary>

                  <form
                    action={`/api/admin/organizations/${organization.id}/decision`}
                    method="post"
                    className="mt-2.5 flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-end"
                  >
                    <label className="block flex-1">
                      <span className="ot-label mb-1 block">Reason</span>
                      <input
                        name="reason"
                        required
                        minLength={10}
                        placeholder="e.g. Verified CIN, domain ownership and HR identity"
                        className="ot-input"
                      />
                    </label>
                    <div className="flex gap-2">
                      {organization.approval_status !== "APPROVED" ? (
                        <button
                          type="submit"
                          name="decision"
                          value="APPROVED"
                          className="ot-btn-primary"
                        >
                          Approve
                        </button>
                      ) : null}
                      {organization.approval_status !== "SUSPENDED" ? (
                        <button
                          type="submit"
                          name="decision"
                          value="SUSPENDED"
                          className="ot-btn-ghost"
                        >
                          Suspend
                        </button>
                      ) : null}
                    </div>
                  </form>
                </details>
              </article>
            );
          })}
        </div>
      </section>

      <div className="ot-card bg-paper/70 p-4 text-[12.5px] leading-relaxed text-muted">
        <span className="font-medium text-ink">Privacy note.</span> Platform
        admins can see organization records, but not candidate letters. Reading a
        document always requires ownership or an HR seat in the issuing
        organization.
      </div>

      <AdminFraudQueue
        fraudReports={fraudReports}
        blacklist={blacklist}
        fraudDecision={params.fraudDecision}
        appealResolved={params.appealResolved}
        fraudError={params.fraudError}
      />
    </div>
  );
}
