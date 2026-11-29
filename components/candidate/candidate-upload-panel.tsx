import Link from "next/link";

import { SectionTitle } from "@/components/ui";
import type { CandidateOfferRow } from "@/lib/queries";
import type { CandidateSubmissionRow } from "@/lib/submissions";
import { formatDateTime } from "@/lib/time";

function verificationPillClass(status: string): string {
  if (status === "VERIFIED") return "ot-pill-ok";
  if (status === "PENDING_VERIFICATION") return "ot-pill-warn";
  return "ot-pill-neutral";
}

function verificationLabel(status: string): string {
  switch (status) {
    case "PENDING_VERIFICATION":
      return "Pending Verification";
    case "VERIFIED":
      return "Verified";
    case "REJECTED":
      return "Rejected";
    case "EXPIRED":
      return "Expired";
    default:
      return status;
  }
}

/**
 * Candidate upload form (PDF + PNG/JPEG/WebP) and submitted letters history list.
 */
export function CandidateUploadPanel({
  offers,
  submissions,
}: {
  offers: CandidateOfferRow[];
  submissions: CandidateSubmissionRow[];
}) {
  return (
    <>
      <div>
        <SectionTitle
          title="Upload offer letter"
          hint="Private PDF or image · starts as Pending Verification"
        />
        <form
          action="/api/app/submissions"
          method="post"
          encType="multipart/form-data"
          className="ot-card space-y-4 p-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="claimed_company"
                className="block text-[12px] font-medium"
              >
                Issuing company <span className="text-warn">*</span>
              </label>
              <input
                id="claimed_company"
                name="claimed_company"
                type="text"
                required
                minLength={2}
                maxLength={120}
                placeholder="e.g. Acme Corp"
                className="ot-input mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="claimed_reference"
                className="block text-[12px] font-medium"
              >
                Offer reference (optional)
              </label>
              <input
                id="claimed_reference"
                name="claimed_reference"
                type="text"
                placeholder="e.g. REF-104"
                className="ot-input mt-1.5"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="claimed_role_title"
                className="block text-[12px] font-medium"
              >
                Role title (optional)
              </label>
              <input
                id="claimed_role_title"
                name="claimed_role_title"
                type="text"
                placeholder="e.g. Software Engineer (SDE-1)"
                className="ot-input mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="offer_id" className="block text-[12px] font-medium">
                Link to existing offer (optional)
              </label>
              <select
                id="offer_id"
                name="offer_id"
                defaultValue=""
                className="ot-input mt-1.5"
              >
                <option value="">Standalone upload (unlinked)</option>
                {offers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.reference} · {offer.org_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="file" className="block text-[12px] font-medium">
              Offer letter PDF or image <span className="text-warn">*</span>
            </label>
            <input
              id="file"
              name="file"
              type="file"
              accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              required
              className="mt-1.5 block w-full text-[13px] text-muted file:mr-3 file:rounded-full file:border file:border-line-strong file:bg-paper file:px-3.5 file:py-1.5 file:text-[12px] file:font-medium file:text-ink hover:file:bg-neutral-soft"
            />
            <p className="mt-1.5 text-[11px] text-muted">
              Validated server-side (%PDF- or PNG/JPEG/WebP magic bytes, max 10 MB)
              and stored outside public web roots.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href="/demo#sample-letters" className="ot-link text-[12px]">
              Download fictional sample PDFs →
            </Link>
            <button type="submit" className="ot-btn-primary">
              Upload for verification
            </button>
          </div>
        </form>
      </div>

      {submissions.length > 0 ? (
        <div>
          <SectionTitle
            title="Submitted letters"
            hint={`${submissions.length} uploaded · tracked separately from official versions`}
          />
          <ul className="space-y-2.5">
            {submissions.map((sub) => {
              let missingSalary = false;
              let providerLabel: string | null = null;
              if (sub.extracted_json) {
                try {
                  const ext = JSON.parse(sub.extracted_json) as {
                    fixedPayPaise?: number | null;
                    ctcTotalPaise?: number | null;
                    provider?: string;
                  };
                  missingSalary =
                    ext.fixedPayPaise === null || ext.ctcTotalPaise === null;
                  providerLabel = ext.provider ?? null;
                } catch {
                  missingSalary = true;
                }
              }

              return (
                <li
                  key={sub.id}
                  className="ot-card flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-medium">
                        {sub.claimed_company}
                      </span>
                      {sub.claimed_reference ? (
                        <span className="ot-mono rounded bg-neutral-soft px-1.5 py-0.5 text-[11px] text-muted">
                          {sub.claimed_reference}
                        </span>
                      ) : null}
                      <span className={verificationPillClass(sub.verification_status)}>
                        {verificationLabel(sub.verification_status)}
                      </span>
                      {sub.is_duplicate ? (
                        <span className="ot-pill-warn">Duplicate upload</span>
                      ) : null}
                    </div>
                    <p className="ot-mono mt-1 text-[12px] text-muted">
                      {sub.filename} · {Math.max(1, Math.round(sub.byte_size / 1024))} KB
                      {sub.linked_offer_reference
                        ? ` · linked to ${sub.linked_offer_reference}`
                        : ""}
                      {providerLabel ? ` · ${providerLabel}` : ""}
                    </p>
                    <p className="mt-1 text-[12px] text-muted">
                      {sub.notes
                        ? `Issuer decision reason: "${sub.notes}"`
                        : missingSalary
                          ? "Salary fields unknown (missing annexure). Upload the annexure or await manual review."
                          : sub.is_duplicate
                            ? sub.duplicate_reason === "SEMANTIC_MATCH"
                              ? "Matches an earlier upload from your account (same employer & offer reference/role)."
                              : "Matches an earlier upload from your account (exact SHA-256 file duplicate)."
                            : `Uploaded ${formatDateTime(sub.created_at)} · awaiting issuer verification.`}
                    </p>
                  </div>
                  <a
                    href={`/api/documents/${sub.document_id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="ot-btn-ghost"
                  >
                    {sub.filename.toLowerCase().endsWith(".pdf")
                      ? "Open PDF"
                      : "Open image"}{" "}
                    <span aria-hidden>↗</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </>
  );
}
