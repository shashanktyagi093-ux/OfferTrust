import { AuditChainVerifier } from "@/components/audit-chain-verifier";
import { EmptyState, PageHeader, SectionTitle, Stat } from "@/components/ui";
import { verifyAuditChain } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  listBlacklistEntries,
  listFraudReportsForAdmin,
} from "@/lib/fraud";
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
        <div
          role="status"
          className="rounded-xl border border-verify/25 bg-verify-soft px-4 py-3 text-[12.5px] text-verify"
        >
          Decision recorded: <span className="font-medium">{params.decision}</span>.
          The organization&apos;s members were notified and the audit chain has a
          new entry.
        </div>
      ) : null}

      {params.error ? (
        <div
          role="alert"
          className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-[12.5px] text-warn"
        >
          {DECISION_ERRORS[params.error] ??
            "The decision could not be recorded. Try again."}
        </div>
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

      {/* Fraud Investigation & Appeals Queue (Phase 7) */}
      <section className="space-y-4 border-t border-line pt-8">
        <SectionTitle
          title="Fraud investigation queue"
          hint={`${fraudReports.length} report${fraudReports.length === 1 ? "" : "s"} · review evidence before blacklisting`}
        />

        {params.fraudDecision ? (
          <div
            role="status"
            className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
          >
            Fraud decision recorded:{" "}
            <span className="font-semibold">{params.fraudDecision}</span>.
          </div>
        ) : null}

        {params.appealResolved ? (
          <div
            role="status"
            className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
          >
            Appeal resolved:{" "}
            <span className="font-semibold">{params.appealResolved}</span>.
          </div>
        ) : null}

        {params.fraudError ? (
          <div
            role="alert"
            className="ot-card border-warn/30 bg-warn-soft/70 px-4 py-3 text-[13px] text-warn"
          >
            Could not record fraud decision ({params.fraudError}).
          </div>
        ) : null}

        {fraudReports.length === 0 ? (
          <EmptyState
            title="No fraud reports filed"
            body="Reports submitted by candidates or HR appear here for investigation and blacklist decisions."
          />
        ) : (
          <ul className="space-y-3">
            {fraudReports.map((rep) => (
              <li key={rep.id} className="ot-card space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-medium">
                        {rep.subject_label}
                      </span>
                      <span className="ot-mono text-[11px] text-muted">
                        {rep.category}
                      </span>
                      <span
                        className={
                          rep.status === "CONFIRMED_BLACKLISTED"
                            ? "ot-pill-warn"
                            : rep.status === "APPEAL_RESOLVED"
                              ? "ot-pill-ok"
                              : "ot-pill-neutral"
                        }
                      >
                        {rep.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-muted">
                      Reported by {rep.reporter_name} ({rep.reporter_email}) ·{" "}
                      {formatDateTime(rep.created_at)}
                    </p>
                  </div>
                </div>

                <p className="rounded-xl bg-paper p-3 text-[12.5px] leading-relaxed text-ink">
                  {rep.evidence_text}
                </p>

                {rep.admin_decision_reason ? (
                  <p className="text-[12px] text-muted">
                    <span className="font-medium text-ink">Decision reason:</span>{" "}
                    {rep.admin_decision_reason}
                  </p>
                ) : null}

                {rep.appeal_text ? (
                  <p className="rounded-xl border border-warn/30 bg-warn-soft/50 p-3 text-[12.5px]">
                    <span className="font-semibold">Appeal submitted:</span>{" "}
                    {rep.appeal_text}
                  </p>
                ) : null}

                {rep.status === "OPEN" || rep.status === "UNDER_REVIEW" ? (
                  <form
                    action={`/api/admin/reports/${rep.id}/decision`}
                    method="post"
                    className="flex flex-wrap items-end gap-2.5 border-t border-line pt-3"
                  >
                    <div className="min-w-[220px] flex-1">
                      <label className="block text-[11px] font-medium text-muted">
                        Investigation reason (min 10 chars)
                      </label>
                      <input
                        name="reason"
                        type="text"
                        required
                        minLength={10}
                        placeholder="e.g. Confirmed tampered CTC against official issuer record"
                        className="ot-input mt-1"
                      />
                    </div>
                    <select
                      name="decision"
                      defaultValue="CONFIRMED_BLACKLISTED"
                      className="ot-input w-auto"
                    >
                      <option value="UNDER_REVIEW">Mark under review</option>
                      <option value="CONFIRMED_BLACKLISTED">
                        Confirm &amp; Blacklist
                      </option>
                      <option value="DISMISSED">Dismiss</option>
                    </select>
                    <button type="submit" className="ot-btn-primary">
                      Record decision
                    </button>
                  </form>
                ) : null}

                {rep.status === "APPEALED" ? (
                  <form
                    action={`/api/admin/reports/${rep.id}/appeal`}
                    method="post"
                    className="flex flex-wrap items-end gap-2.5 border-t border-line pt-3"
                  >
                    <div className="min-w-[220px] flex-1">
                      <label className="block text-[11px] font-medium text-muted">
                        Appeal resolution reason (min 10 chars)
                      </label>
                      <input
                        name="resolution_reason"
                        type="text"
                        required
                        minLength={10}
                        placeholder="e.g. Reviewed supporting documents and lifted blacklist"
                        className="ot-input mt-1"
                      />
                    </div>
                    <select
                      name="outcome"
                      defaultValue="LIFT_BLACKLIST"
                      className="ot-input w-auto"
                    >
                      <option value="LIFT_BLACKLIST">Lift blacklist</option>
                      <option value="UPHOLD">Uphold decision</option>
                    </select>
                    <button type="submit" className="ot-btn-primary">
                      Resolve appeal
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Blacklist Registry */}
      <section className="space-y-3 border-t border-line pt-8">
        <SectionTitle
          title="Blacklist registry"
          hint={`${blacklist.filter((b) => b.status === "ACTIVE").length} active · backed by verified decisions`}
        />
        {blacklist.length === 0 ? (
          <EmptyState
            title="No blacklist entries"
            body="Confirmed fraud decisions create a traceable blacklist entry here."
          />
        ) : (
          <ul className="space-y-2.5">
            {blacklist.map((entry) => (
              <li
                key={entry.id}
                className="ot-card flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{entry.subject_label}</span>
                    <span className="ot-mono text-[11px] text-muted">
                      {entry.subject_type}
                    </span>
                    <span
                      className={
                        entry.status === "ACTIVE" ? "ot-pill-warn" : "ot-pill-ok"
                      }
                    >
                      {entry.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-muted">{entry.reason}</p>
                </div>
                <span className="text-[11px] text-muted">
                  By {entry.created_by_name} · {formatDateTime(entry.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
