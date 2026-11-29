import { EmptyState, SectionTitle, StatusBanner } from "@/components/ui";
import type { BlacklistRow, FraudReportRow } from "@/lib/fraud";
import { formatDateTime } from "@/lib/time";

/**
 * Admin fraud investigation queue, appeal resolution forms, and blacklist registry.
 */
export function AdminFraudQueue({
  fraudReports,
  blacklist,
  fraudDecision,
  appealResolved,
  fraudError,
}: {
  fraudReports: FraudReportRow[];
  blacklist: BlacklistRow[];
  fraudDecision?: string;
  appealResolved?: string;
  fraudError?: string;
}) {
  return (
    <>
      <section className="space-y-4 border-t border-line pt-8">
        <SectionTitle
          title="Fraud investigation queue"
          hint={`${fraudReports.length} report${fraudReports.length === 1 ? "" : "s"} · review evidence before blacklisting`}
        />

        {fraudDecision ? (
          <StatusBanner tone="ok">
            Fraud decision recorded:{" "}
            <span className="font-semibold">{fraudDecision}</span>.
          </StatusBanner>
        ) : null}

        {appealResolved ? (
          <StatusBanner tone="ok">
            Appeal resolved:{" "}
            <span className="font-semibold">{appealResolved}</span>.
          </StatusBanner>
        ) : null}

        {fraudError ? (
          <StatusBanner tone="warn">
            Could not record fraud decision ({fraudError}).
          </StatusBanner>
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
                      <label
                        htmlFor={`fraud-reason-${rep.id}`}
                        className="block text-[11px] font-medium text-muted"
                      >
                        Investigation reason (min 10 chars)
                      </label>
                      <input
                        id={`fraud-reason-${rep.id}`}
                        name="reason"
                        type="text"
                        required
                        minLength={10}
                        placeholder="e.g. Confirmed tampered CTC against official issuer record"
                        className="ot-input mt-1"
                      />
                    </div>
                    <div>
                      <label htmlFor={`fraud-decision-${rep.id}`} className="sr-only">
                        Investigation decision
                      </label>
                      <select
                        id={`fraud-decision-${rep.id}`}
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
                    </div>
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
                      <label
                        htmlFor={`appeal-reason-${rep.id}`}
                        className="block text-[11px] font-medium text-muted"
                      >
                        Appeal resolution reason (min 10 chars)
                      </label>
                      <input
                        id={`appeal-reason-${rep.id}`}
                        name="resolution_reason"
                        type="text"
                        required
                        minLength={10}
                        placeholder="e.g. Reviewed supporting documents and lifted blacklist"
                        className="ot-input mt-1"
                      />
                    </div>
                    <div>
                      <label htmlFor={`appeal-outcome-${rep.id}`} className="sr-only">
                        Appeal outcome
                      </label>
                      <select
                        id={`appeal-outcome-${rep.id}`}
                        name="outcome"
                        defaultValue="LIFT_BLACKLIST"
                        className="ot-input w-auto"
                      >
                        <option value="LIFT_BLACKLIST">Lift blacklist</option>
                        <option value="UPHOLD">Uphold decision</option>
                      </select>
                    </div>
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
    </>
  );
}
