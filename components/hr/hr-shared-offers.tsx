import { CrossOfferChecker } from "@/components/cross-offer-checker";
import { EmptyState, SectionTitle, StatusBanner } from "@/components/ui";
import type { SharedOfferProjection } from "@/lib/consent";
import { formatDate } from "@/lib/time";

/**
 * Displays candidate-consented cross-offer projections, live cross-check lookup,
 * and the external HR access request form.
 */
export function HrSharedOffersSection({
  orgName,
  sharedOffers,
  inactiveGrantsCount,
  accessRequested,
  accessError,
}: {
  orgName: string;
  sharedOffers: SharedOfferProjection[];
  inactiveGrantsCount: number;
  accessRequested?: string;
  accessError?: string;
}) {
  return (
    <section className="space-y-4 border-t border-line pt-8">
      <SectionTitle
        title={`Offers shared with ${orgName}`}
        hint="Consent-gated · only candidate-approved fields are returned"
      />

      {accessRequested === "1" ? (
        <StatusBanner tone="ok">
          Access request sent to the candidate. Shared fields will appear here
          once they grant consent.
        </StatusBanner>
      ) : null}

      {accessError ? (
        <StatusBanner tone="warn">
          Access request failed ({accessError}).
        </StatusBanner>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.85fr]">
        <div>
          {sharedOffers.length === 0 ? (
            <EmptyState
              title={
                inactiveGrantsCount > 0
                  ? "Previously shared offer access was revoked or expired"
                  : "No candidate has shared an offer with your organization"
              }
              body={
                inactiveGrantsCount > 0
                  ? "The candidate revoked or expired prior access. Private fields and letters are no longer returned."
                  : "Request access on the right. Once a candidate approves specific fields, only those permitted fields appear here."
              }
            />
          ) : (
            <ul className="space-y-3">
              {sharedOffers.map((item) => (
                <li key={item.grant_id} className="ot-card space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-medium">
                        {item.candidate_name}{" "}
                        <span className="ot-mono text-[11px] text-muted">
                          ({item.candidate_email})
                        </span>
                      </p>
                      <p className="ot-mono text-[11px] text-muted">
                        {item.offer_reference} · v{item.version_no} · expires{" "}
                        {formatDate(item.expires_at)}
                      </p>
                    </div>
                    {item.is_superseded ? (
                      <span className="ot-pill-warn">
                        v{item.version_no} superseded
                      </span>
                    ) : (
                      <span className="ot-pill-ok">Verified share</span>
                    )}
                  </div>

                  <dl className="grid gap-2 sm:grid-cols-3">
                    {item.existence_only ? (
                      <div className="rounded-lg bg-paper px-3 py-2 text-[12px] sm:col-span-3">
                        <dt className="text-muted">Offer status claim</dt>
                        <dd className="font-medium">
                          Verified offer held on OfferTrust (detailed terms withheld by candidate)
                        </dd>
                      </div>
                    ) : null}
                    {item.company !== null ? (
                      <div className="rounded-lg bg-paper px-3 py-2 text-[12px]">
                        <dt className="text-muted">Company</dt>
                        <dd className="font-medium">{item.company}</dd>
                      </div>
                    ) : null}
                    {item.role_title !== null ? (
                      <div className="rounded-lg bg-paper px-3 py-2 text-[12px]">
                        <dt className="text-muted">Role</dt>
                        <dd className="font-medium">{item.role_title}</dd>
                      </div>
                    ) : null}
                    {item.ctc_total !== null ? (
                      <div className="rounded-lg bg-paper px-3 py-2 text-[12px]">
                        <dt className="text-muted">Total CTC</dt>
                        <dd className="font-medium">{item.ctc_total}</dd>
                      </div>
                    ) : null}
                    {item.fixed_pay !== null ? (
                      <div className="rounded-lg bg-paper px-3 py-2 text-[12px]">
                        <dt className="text-muted">Fixed pay</dt>
                        <dd className="font-medium">{item.fixed_pay}</dd>
                      </div>
                    ) : null}
                    {item.variable_pay !== null ? (
                      <div className="rounded-lg bg-paper px-3 py-2 text-[12px]">
                        <dt className="text-muted">Variable pay</dt>
                        <dd className="font-medium">{item.variable_pay}</dd>
                      </div>
                    ) : null}
                    {item.joining_date !== null ? (
                      <div className="rounded-lg bg-paper px-3 py-2 text-[12px]">
                        <dt className="text-muted">Joining date</dt>
                        <dd className="font-medium">{formatDate(item.joining_date)}</dd>
                      </div>
                    ) : null}
                    {item.status !== null ? (
                      <div className="rounded-lg bg-paper px-3 py-2 text-[12px]">
                        <dt className="text-muted">Status</dt>
                        <dd className="font-medium">{item.status}</dd>
                      </div>
                    ) : null}
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          <CrossOfferChecker />

          <form
            action="/api/hr/access-requests"
            method="post"
            className="ot-card space-y-3.5 p-4 self-start"
          >
            <p className="ot-label">Request candidate offer check</p>
            <div>
              <label
                htmlFor="req_candidate_email"
                className="block text-[12px] font-medium"
              >
                Candidate email
              </label>
              <input
                id="req_candidate_email"
                name="candidate_email"
                type="email"
                required
                defaultValue="aisha@demo.offertrust"
                className="ot-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor="req_purpose"
                className="block text-[12px] font-medium"
              >
                Purpose
              </label>
              <input
                id="req_purpose"
                name="purpose"
                type="text"
                required
                minLength={5}
                defaultValue="Verify competing offer before final compensation call"
                className="ot-input mt-1"
              />
            </div>
            <button type="submit" className="ot-btn-primary w-full">
              Send access request
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
