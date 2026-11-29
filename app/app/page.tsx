import Link from "next/link";

import { BlacklistBanner } from "@/components/blacklist-banner";
import { FraudReportSection } from "@/components/fraud-report-section";
import { NotificationsPanel } from "@/components/notifications-panel";
import { OfferComparator } from "@/components/offer-comparator";
import { OfferList } from "@/components/offer-list";
import { PageHeader, SectionTitle, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import {
  countActiveGrantsForCandidate,
  listAccessRequestsForCandidate,
} from "@/lib/consent";
import {
  getActiveBlacklistForUser,
  listFraudReportsForReporter,
} from "@/lib/fraud";
import {
  listNotificationsForUser,
  listOffersForCandidate,
  listUnlinkedDocumentsForOwner,
} from "@/lib/queries";
import { listSubmissionsForCandidate } from "@/lib/submissions";
import { formatDate, formatDateTime } from "@/lib/time";
import { listCompensationBenchmarks } from "@/lib/transparency";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My offers - OfferTrust",
};

const UPLOAD_ERROR_MESSAGES: Record<string, string> = {
  INVALID_COMPANY: "Enter the issuing company name (2 to 120 characters).",
  INVALID_FILE: "Choose a PDF or image file (PNG, JPEG, WebP) to upload.",
  FILE_TOO_LARGE: "Offer files must be 10 MB or smaller.",
  NOT_A_PDF: "Only valid PDF (%PDF-), PNG, JPEG, or WebP files are accepted.",
  UNSUPPORTED_FORMAT:
    "Only valid PDF (%PDF-), PNG, JPEG, or WebP files are accepted.",
  OFFER_NOT_FOUND: "The selected offer record was not found for your account.",
  UPLOAD_FAILED: "Could not save your upload. Please try again.",
};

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

export default async function CandidateHome({
  searchParams,
}: {
  searchParams: Promise<{
    uploaded?: string;
    error?: string;
    reported?: string;
    appealed?: string;
    reportError?: string;
  }>;
}) {
  const user = await requireUser(["CANDIDATE"]);
  const params = await searchParams;
  const offers = listOffersForCandidate(user.id);
  const unlinked = listUnlinkedDocumentsForOwner(user.id);
  const submissions = listSubmissionsForCandidate(user.id);
  const notifications = listNotificationsForUser(user.id);
  const activeGrantsCount = countActiveGrantsForCandidate(user.id);
  const pendingAccessRequests = listAccessRequestsForCandidate(user.id).filter(
    (r) => r.status === "PENDING",
  );
  const fraudReports = listFraudReportsForReporter(user.id);
  const blacklistEntries = getActiveBlacklistForUser(user);
  const benchmarks = listCompensationBenchmarks();

  const firstName = user.name.split(" ")[0];
  const pendingCount = submissions.filter(
    (s) => s.verification_status === "PENDING_VERIFICATION",
  ).length;
  const privateDocCount =
    offers.filter((o) => o.document_id).length + submissions.length;
  const letterName =
    offers.find((offer) => offer.filename)?.filename ??
    submissions[0]?.filename ??
    unlinked[0]?.filename ??
    "the letter";

  const errorMessage = params.error
    ? (UPLOAD_ERROR_MESSAGES[params.error] ?? "Upload could not be completed.")
    : null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Candidate workspace"
        title={`Hello, ${firstName}.`}
        description="The letters you received, held privately until you decide otherwise. Opening one calls the server with your session - the file is never public."
      />

      <BlacklistBanner entries={blacklistEntries} />

      {params.uploaded === "1" ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
        >
          Offer letter uploaded privately and queued as{" "}
          <span className="font-semibold">Pending Verification</span>.
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="ot-card border-warn/30 bg-warn-soft/70 px-4 py-3 text-[13px] text-warn"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat
          label="Offers received"
          value={offers.length}
          hint="Official records"
        />
        <Stat
          label="Pending verification"
          value={pendingCount}
          hint="Candidate uploads"
        />
        <Stat
          label="Shared with recruiters"
          value={activeGrantsCount}
          hint="Active consent grants"
        />
        <Stat
          label="Private documents"
          value={privateDocCount}
          hint="Local storage"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section className="space-y-8">
          <div>
            <SectionTitle
              title="My offers"
              hint="Newest first · official records"
            />
            <OfferList offers={offers} />
          </div>

          <OfferComparator offers={offers} benchmarks={benchmarks} />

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
                  <label
                    htmlFor="offer_id"
                    className="block text-[12px] font-medium"
                  >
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
                <label
                  htmlFor="file"
                  className="block text-[12px] font-medium"
                >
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
                  Validated server-side (%PDF- or PNG/JPEG/WebP magic bytes, max
                  10 MB) and stored outside public web roots.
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
                          <span
                            className={verificationPillClass(
                              sub.verification_status,
                            )}
                          >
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

          {unlinked.length > 0 ? (
            <div>
              <SectionTitle
                title="Letters on file"
                hint="Pre-staged issuer copies not yet linked to an official record"
              />
              <ul className="space-y-2.5">
                {unlinked.map((document) => (
                  <li
                    key={document.id}
                    className="ot-card flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div>
                      <p className="ot-mono text-[12px]">{document.filename}</p>
                      <p className="mt-0.5 text-[11.5px] text-muted">
                        {document.org_name ?? "Issuer not recorded"} · added{" "}
                        {formatDate(document.created_at)} · private PDF
                      </p>
                    </div>
                    <a
                      href={`/api/documents/${document.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="ot-btn-ghost"
                    >
                      Open letter <span aria-hidden>↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <aside className="space-y-4">
          {pendingAccessRequests.length > 0 ? (
            <div className="ot-card border-warn/30 bg-warn-soft/40 p-4">
              <p className="ot-label">Recruiter access requests</p>
              <ul className="mt-2.5 space-y-2.5">
                {pendingAccessRequests.map((req) => (
                  <li key={req.id} className="border-b border-line pb-2.5 text-[12px] last:border-b-0 last:pb-0">
                    <p className="font-medium text-ink">
                      {req.requester_org_name} ({req.requester_name})
                    </p>
                    <p className="mt-0.5 text-muted">&ldquo;{req.purpose}&rdquo;</p>
                    {offers[0] ? (
                      <Link
                        href={`/app/offers/${offers[0].id}`}
                        className="ot-link mt-1 inline-block text-[11.5px]"
                      >
                        Review &amp; share selectively →
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <NotificationsPanel
            notifications={notifications}
            returnTo="/app"
          />

          <div className="ot-card p-4">
            <p className="ot-label">Access boundary</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Who can open{" "}
              <span className="ot-mono text-ink">{letterName}</span>:
            </p>

            <ul className="mt-3 space-y-0">
              {[
                { who: `You, ${user.name}`, result: "200", ok: true },
                { who: "Issuing org HR (for linked letters)", result: "200", ok: true },
                { who: "Other candidates / recruiters", result: "403", ok: false },
                { who: "Signed-out visitor", result: "401", ok: false },
              ].map((row) => (
                <li
                  key={row.who}
                  className="flex items-center justify-between gap-3 border-b border-line py-2 text-[12px] last:border-b-0"
                >
                  <span className={row.ok ? "text-ink" : "text-muted"}>
                    {row.who}
                  </span>
                  <span
                    className={`ot-mono rounded px-1.5 py-0.5 text-[10.5px] ${
                      row.ok
                        ? "bg-verify-soft text-verify"
                        : "bg-neutral-soft text-muted"
                    }`}
                  >
                    {row.result}
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              These are real HTTP responses from{" "}
              <span className="ot-mono">/api/documents/…</span>, not hidden
              links.
            </p>
          </div>

          <div className="ot-card bg-paper/70 p-4">
            <p className="ot-label">Next on this screen</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Phase 4 extracts terms with page and verbatim source evidence;
              Phase 5 compares your uploads against official revisions.
            </p>
            <Link href="/" className="ot-link mt-3 inline-block text-[12px]">
              Back to the overview
            </Link>
          </div>
        </aside>
      </div>

      <FraudReportSection
        reports={fraudReports}
        reportedFlag={params.reported === "1"}
        appealedFlag={params.appealed === "1"}
        reportError={params.reportError}
      />
    </div>
  );
}
