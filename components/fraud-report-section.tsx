import { SectionTitle } from "@/components/ui";
import type { FraudReportRow } from "@/lib/fraud";
import { formatDateTime } from "@/lib/time";

function fraudStatusPill(status: string): string {
  if (status === "CONFIRMED_BLACKLISTED") return "ot-pill-warn";
  if (status === "APPEAL_RESOLVED" || status === "DISMISSED") return "ot-pill-ok";
  return "ot-pill-neutral";
}

export function FraudReportSection({
  reports,
  reportedFlag,
  appealedFlag,
  reportError,
}: {
  reports: FraudReportRow[];
  reportedFlag?: boolean;
  appealedFlag?: boolean;
  reportError?: string;
}) {
  return (
    <section className="space-y-4 border-t border-line pt-8">
      <SectionTitle
        title="Report fake or misleading offer"
        hint="Private evidence · reviewed by platform admin before any blacklisting"
      />

      {reportedFlag ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
        >
          Fraud report submitted privately for admin investigation.
        </div>
      ) : null}

      {appealedFlag ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
        >
          Appeal submitted. Platform admins will review your explanation.
        </div>
      ) : null}

      {reportError ? (
        <div
          role="alert"
          className="ot-card border-warn/30 bg-warn-soft/70 px-4 py-3 text-[13px] text-warn"
        >
          Report action failed ({reportError}).
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <form
          action="/api/reports"
          method="post"
          className="ot-card space-y-3.5 p-5 self-start"
        >
          <div>
            <label
              htmlFor="subject_label"
              className="block text-[12px] font-medium"
            >
              Company, person, or offer reference{" "}
              <span className="text-warn">*</span>
            </label>
            <input
              id="subject_label"
              name="subject_label"
              type="text"
              required
              minLength={2}
              maxLength={140}
              placeholder="e.g. Fake Recruiter / Tampered Offer"
              className="ot-input mt-1"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="category"
                className="block text-[12px] font-medium"
              >
                Category
              </label>
              <select id="category" name="category" className="ot-input mt-1">
                <option value="FAKE_LETTER">Fake offer letter</option>
                <option value="TAMPERED_COMPENSATION">
                  Tampered compensation
                </option>
                <option value="IMPERSONATION">HR / company impersonation</option>
                <option value="FEE_DEMAND">Illegal fee / payment demand</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="subject_email"
                className="block text-[12px] font-medium"
              >
                Account email (optional)
              </label>
              <input
                id="subject_email"
                name="subject_email"
                type="email"
                placeholder="suspect@example.com"
                className="ot-input mt-1"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="evidence_text"
              className="block text-[12px] font-medium"
            >
              Evidence &amp; details (min 10 chars){" "}
              <span className="text-warn">*</span>
            </label>
            <textarea
              id="evidence_text"
              name="evidence_text"
              required
              minLength={10}
              rows={3}
              placeholder="Describe the discrepancy, payment handle, or misleading claim..."
              className="ot-input mt-1"
            />
          </div>

          <button type="submit" className="ot-btn-primary">
            Submit private report
          </button>
        </form>

        <div className="space-y-3">
          <p className="ot-label">Your submitted reports ({reports.length})</p>
          {reports.length === 0 ? (
            <p className="ot-card p-4 text-[13px] text-muted">
              No fraud reports submitted from your account.
            </p>
          ) : (
            <ul className="space-y-3">
              {reports.map((rep) => (
                <li key={rep.id} className="ot-card space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-medium">
                      {rep.subject_label}
                    </span>
                    <span className={fraudStatusPill(rep.status)}>
                      {rep.status}
                    </span>
                  </div>
                  <p className="ot-mono text-[11px] text-muted">
                    {rep.category} · {formatDateTime(rep.created_at)}
                  </p>
                  <p className="text-[12.5px] leading-relaxed text-muted">
                    {rep.evidence_text}
                  </p>

                  {rep.admin_decision_reason ? (
                    <p className="rounded-lg bg-paper px-3 py-2 text-[12px]">
                      <span className="font-medium">Admin decision:</span>{" "}
                      {rep.admin_decision_reason}
                    </p>
                  ) : null}

                  {rep.appeal_resolution_reason ? (
                    <p className="rounded-lg bg-verify-soft/50 px-3 py-2 text-[12px] text-verify">
                      <span className="font-medium">Appeal resolution:</span>{" "}
                      {rep.appeal_resolution_reason}
                    </p>
                  ) : null}

                  {rep.status === "CONFIRMED_BLACKLISTED" ||
                  rep.status === "DISMISSED" ? (
                    <form
                      action={`/api/reports/${rep.id}/appeal`}
                      method="post"
                      className="flex flex-wrap gap-2 border-t border-line pt-2.5"
                    >
                      <input
                        name="appeal_text"
                        type="text"
                        required
                        minLength={10}
                        aria-label={`Appeal explanation for ${rep.subject_label}`}
                        placeholder="Submit appeal explanation (min 10 chars)"
                        className="ot-input flex-1"
                      />
                      <button type="submit" className="ot-btn-ghost">
                        Appeal decision
                      </button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
