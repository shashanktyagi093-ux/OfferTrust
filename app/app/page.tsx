import Link from "next/link";

import { BlacklistBanner } from "@/components/blacklist-banner";
import { CandidateUploadPanel } from "@/components/candidate/candidate-upload-panel";
import { FraudReportSection } from "@/components/fraud-report-section";
import { NotificationsPanel } from "@/components/notifications-panel";
import { OfferComparator } from "@/components/offer-comparator";
import { OfferList } from "@/components/offer-list";
import { PageHeader, SectionTitle, Stat, StatusBanner } from "@/components/ui";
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
import { formatDate } from "@/lib/time";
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
        <StatusBanner tone="ok">
          Offer letter uploaded privately and queued as{" "}
          <span className="font-semibold">Pending Verification</span>.
        </StatusBanner>
      ) : null}

      {errorMessage ? (
        <StatusBanner tone="warn">{errorMessage}</StatusBanner>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Offers received" value={offers.length} hint="Official records" />
        <Stat label="Pending verification" value={pendingCount} hint="Candidate uploads" />
        <Stat
          label="Shared with recruiters"
          value={activeGrantsCount}
          hint="Active consent grants"
        />
        <Stat label="Private documents" value={privateDocCount} hint="Local storage" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section className="space-y-8">
          <div>
            <SectionTitle title="My offers" hint="Newest first · official records" />
            <OfferList offers={offers} />
          </div>

          <OfferComparator offers={offers} benchmarks={benchmarks} />

          <CandidateUploadPanel offers={offers} submissions={submissions} />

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
                  <li
                    key={req.id}
                    className="border-b border-line pb-2.5 text-[12px] last:border-b-0 last:pb-0"
                  >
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

          <NotificationsPanel notifications={notifications} returnTo="/app" />

          <div className="ot-card p-4">
            <p className="ot-label">Access boundary</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Who can open <span className="ot-mono text-ink">{letterName}</span>:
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
              <span className="ot-mono">/api/documents/…</span>, not hidden links.
            </p>
          </div>

          <div className="ot-card bg-paper/70 p-4">
            <p className="ot-label">Next on this screen</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              AI &amp; local extraction captures terms with verbatim source evidence;
              HR compares your uploads against official revisions.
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
