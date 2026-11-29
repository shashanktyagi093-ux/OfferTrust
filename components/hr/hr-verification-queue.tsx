import Link from "next/link";

import { SubmissionInspector } from "@/components/submission-inspector";
import { EmptyState, SectionTitle, StatusBanner } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import type { OrgSubmissionQueueRow } from "@/lib/verification";

/**
 * HR queue for comparing candidate-uploaded letters against official records and
 * recording explicit issuer verification decisions.
 */
export function HrVerificationQueue({
  queue,
  orgApprovalStatus,
  orgRole,
  verifiedParam,
  verifyErrorParam,
}: {
  queue: OrgSubmissionQueueRow[];
  orgApprovalStatus: string;
  orgRole: string;
  verifiedParam?: string;
  verifyErrorParam?: string;
}) {
  const canVerify =
    orgApprovalStatus === "APPROVED" &&
    (orgRole === "HR" || orgRole === "ADMIN");

  return (
    <section className="space-y-4 border-t border-line pt-8">
      <SectionTitle
        title="Candidate verification queue"
        hint={`${queue.length} submission${queue.length === 1 ? "" : "s"} · extracted evidence & discrepancy checks`}
      />

      {verifiedParam ? (
        <StatusBanner tone="ok">
          Verification decision recorded:{" "}
          <span className="font-semibold">{verifiedParam}</span>.
        </StatusBanner>
      ) : null}

      {verifyErrorParam ? (
        <StatusBanner tone="warn">
          Verification decision failed ({verifyErrorParam}).
        </StatusBanner>
      ) : null}

      {queue.length === 0 ? (
        <EmptyState
          title="No candidate submissions for your organization yet"
          body="When a candidate uploads an offer letter naming your organization, extracted terms, duplicate flags, and discrepancies appear here."
        />
      ) : (
        <ul className="space-y-4">
          {queue.map((item) => (
            <li key={item.id} className="ot-card space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-medium">
                      {item.candidate_name}
                    </span>
                    <span className="ot-mono text-[11.5px] text-muted">
                      {item.claimed_reference ?? "No ref"}
                    </span>
                    <span
                      className={
                        item.verification_status === "VERIFIED"
                          ? "ot-pill-ok"
                          : item.verification_status === "PENDING_VERIFICATION"
                            ? "ot-pill-warn"
                            : "ot-pill-neutral"
                      }
                    >
                      {item.verification_status}
                    </span>
                    {item.is_duplicate ? (
                      <span className="ot-pill-warn">Duplicate upload</span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-[12px] text-muted">
                    {item.candidate_email} · {item.filename} · uploaded{" "}
                    {formatDateTime(item.created_at)}
                  </p>
                </div>
                {item.matched_offer_id ? (
                  <Link
                    href={`/hr/offers/${item.matched_offer_id}`}
                    className="ot-btn-ghost"
                  >
                    Official record →
                  </Link>
                ) : null}
              </div>

              {item.discrepancies.length > 0 ? (
                <div className="rounded-xl border border-warn/30 bg-warn-soft/60 p-3.5 text-[12.5px]">
                  <p className="font-semibold text-warn">
                    Discrepancies against official record ({item.discrepancies.length})
                  </p>
                  <ul className="mt-2 space-y-2">
                    {item.discrepancies.map((d) => (
                      <li
                        key={d.field}
                        className="border-t border-warn/20 pt-2 first:border-t-0 first:pt-0"
                      >
                        <p className="font-medium text-ink">
                          {d.field}: official{" "}
                          <span className="ot-mono text-verify">{d.officialValue}</span>{" "}
                          vs. PDF{" "}
                          <span className="ot-mono text-warn">{d.claimedValue}</span>
                        </p>
                        {d.excerpt ? (
                          <p className="ot-mono mt-0.5 text-[11px] text-muted">
                            Page {d.page ?? "?"}: &ldquo;{d.excerpt}&rdquo;
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : item.matched_offer_id && item.extracted?.status === "EXTRACTED" ? (
                <p className="rounded-xl border border-verify/25 bg-verify-soft/50 px-3.5 py-2 text-[12px] text-verify">
                  Extracted terms match the official {item.claimed_reference} record.
                </p>
              ) : null}

              <SubmissionInspector
                submissionId={item.id}
                assessment={item.assessment}
                evidence={item.extracted?.evidence ?? []}
              />

              {canVerify ? (
                <form
                  action={`/api/hr/submissions/${item.id}/verify`}
                  method="post"
                  className="flex flex-wrap items-end gap-2.5 border-t border-line pt-3"
                >
                  <div className="min-w-[220px] flex-1">
                    <label
                      htmlFor={`reason-${item.id}`}
                      className="block text-[11px] font-medium text-muted"
                    >
                      Verification reason (min 5 chars)
                    </label>
                    <input
                      id={`reason-${item.id}`}
                      name="reason"
                      type="text"
                      required
                      minLength={5}
                      placeholder="e.g. Matches official OT-001 v1 terms"
                      className="ot-input mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor={`decision-${item.id}`} className="sr-only">
                      Verification decision
                    </label>
                    <select
                      id={`decision-${item.id}`}
                      name="decision"
                      defaultValue={item.discrepancies.length > 0 ? "REJECTED" : "VERIFIED"}
                      className="ot-input w-auto"
                    >
                      <option value="VERIFIED">Verify</option>
                      <option value="REJECTED">Reject</option>
                      <option value="EXPIRED">Mark Expired</option>
                    </select>
                  </div>
                  <button type="submit" className="ot-btn-primary">
                    Record decision
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
