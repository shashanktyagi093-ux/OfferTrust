import { EmptyState, SectionTitle } from "@/components/ui";

/**
 * HR form section for publishing version 1 of an official offer record.
 */
export function HrIssueOfferForm({
  canIssue,
  isAuthorizedIssuer,
  hasOffers,
  unlinkedLettersCount,
}: {
  canIssue: boolean;
  isAuthorizedIssuer: boolean;
  hasOffers: boolean;
  unlinkedLettersCount: number;
}) {
  return (
    <div>
      <SectionTitle
        id="issue"
        title="Publish an official offer"
        hint="Version 1 · immutable"
      />
      {canIssue ? (
        <details className="ot-card overflow-hidden" open={!hasOffers}>
          <summary className="cursor-pointer list-none px-4 py-3 text-[13px] font-medium marker:hidden">
            <span className="flex items-center justify-between gap-3">
              <span>New offer record</span>
              <span className="text-[11px] font-normal text-muted">
                {unlinkedLettersCount} unlinked letter
                {unlinkedLettersCount === 1 ? "" : "s"} on file
              </span>
            </span>
          </summary>

          <form
            action="/api/hr/offers"
            method="post"
            className="border-t border-line px-4 py-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="ot-label mb-1 block">Reference</span>
                <input
                  name="reference"
                  required
                  defaultValue="OT-001"
                  className="ot-input"
                />
              </label>
              <label className="block">
                <span className="ot-label mb-1 block">Candidate email</span>
                <input
                  name="candidateEmail"
                  type="email"
                  required
                  defaultValue="aisha@demo.offertrust"
                  className="ot-input"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="ot-label mb-1 block">Role title</span>
                <input
                  name="roleTitle"
                  required
                  defaultValue="Software Engineer (SDE-1)"
                  className="ot-input"
                />
              </label>
              <label className="block">
                <span className="ot-label mb-1 block">Level</span>
                <input name="level" defaultValue="SDE-1" className="ot-input" />
              </label>
              <label className="block">
                <span className="ot-label mb-1 block">Location</span>
                <input
                  name="location"
                  defaultValue="Bengaluru, India"
                  className="ot-input"
                />
              </label>
              <label className="block">
                <span className="ot-label mb-1 block">Fixed pay (INR / year)</span>
                <input
                  name="fixedPay"
                  required
                  inputMode="numeric"
                  defaultValue="10,00,000"
                  className="ot-input"
                />
              </label>
              <label className="block">
                <span className="ot-label mb-1 block">
                  Variable pay, up to (INR)
                </span>
                <input
                  name="variablePay"
                  inputMode="numeric"
                  defaultValue="2,00,000"
                  className="ot-input"
                />
              </label>
              <label className="block">
                <span className="ot-label mb-1 block">Joining date</span>
                <input
                  name="joiningDate"
                  type="date"
                  required
                  defaultValue="2027-02-01"
                  className="ot-input"
                />
              </label>
              <label className="block">
                <span className="ot-label mb-1 block">Employment type</span>
                <input
                  name="employmentType"
                  defaultValue="Full-time, permanent"
                  className="ot-input"
                />
              </label>
            </div>

            <input type="hidden" name="currency" value="INR" />
            <input type="hidden" name="payPeriod" value="ANNUAL" />

            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              The letter on file for this candidate is attached automatically.
              Total CTC is computed as fixed + variable + bonus + equity, stored
              in paise.
            </p>

            <button type="submit" className="ot-btn-primary mt-3">
              Publish v1
            </button>
          </form>
        </details>
      ) : (
        <EmptyState
          title="Issuance is locked"
          body={
            isAuthorizedIssuer
              ? "This organization needs approval from a platform admin before it can publish offers."
              : "Your seat is read-only. Ask an authorized issuer at this organization to publish the record."
          }
        />
      )}
    </div>
  );
}
