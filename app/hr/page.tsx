import Link from "next/link";

import { AuditChainVerifier } from "@/components/audit-chain-verifier";
import { BlacklistBanner } from "@/components/blacklist-banner";
import { FraudReportSection } from "@/components/fraud-report-section";
import { HrIssueOfferForm } from "@/components/hr/hr-issue-offer-form";
import { HrSharedOffersSection } from "@/components/hr/hr-shared-offers";
import { HrVerificationQueue } from "@/components/hr/hr-verification-queue";
import { NotificationsPanel } from "@/components/notifications-panel";
import {
  EmptyState,
  PageHeader,
  SectionTitle,
  Stat,
  StatusBanner,
} from "@/components/ui";
import { verifyAuditChain } from "@/lib/audit";
import { primaryMembership, requireUser } from "@/lib/auth";
import {
  countInactiveGrantsForOrg,
  listSharedOffersForOrg,
} from "@/lib/consent";
import { getDb } from "@/lib/db";
import {
  getActiveBlacklistForUser,
  listFraudReportsForReporter,
} from "@/lib/fraud";
import { formatPaise } from "@/lib/money";
import { listOffersForOrg } from "@/lib/offers";
import {
  getLatestApproval,
  getOrganization,
  listDocumentsForOrg,
  listMembersForOrg,
  listNotificationsForUser,
} from "@/lib/queries";
import { formatDate, formatDateTime } from "@/lib/time";
import { listOrgVerificationQueue } from "@/lib/verification";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Hiring team - OfferTrust",
};

const ISSUE_ERRORS: Record<string, string> = {
  NOT_AUTHORIZED:
    "Only an authorized issuer at this organization can publish an offer.",
  ORG_NOT_APPROVED:
    "This organization is not approved yet, so issuance is locked.",
  ORG_BLACKLISTED:
    "Offer issuance is suspended while an active blacklist entry applies to this organization or issuer.",
  CANDIDATE_NOT_FOUND: "No candidate account matches that email.",
  REFERENCE_EXISTS: "That offer reference already exists for this organization.",
  INVALID_REFERENCE: "Use a reference such as OT-001 (letters, digits, hyphens).",
  INVALID_AMOUNT: "Pay components must be positive rupee amounts.",
  INVALID_DATE: "Joining date must be a real calendar date.",
  INVALID_ROLE: "A role title is required.",
  INVALID_CURRENCY: "This demo supports INR offers only.",
  DOCUMENT_NOT_AVAILABLE:
    "No unlinked letter is on file for that candidate and organization.",
};

export default async function HrHome({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    issued?: string;
    verified?: string;
    verifyError?: string;
    accessRequested?: string;
    accessError?: string;
    reported?: string;
    appealed?: string;
    reportError?: string;
  }>;
}) {
  const user = await requireUser(["HR"]);
  const membership = primaryMembership(user);
  const org = membership ? getOrganization(membership.org_id) : undefined;

  if (!membership || !org) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Hiring team"
          title="No organization membership"
          description="This account is not attached to an organization, so it has no letters in scope."
        />
        <EmptyState
          title="Nothing to show yet"
          body="Ask a platform admin to attach this account to an approved organization."
        />
      </div>
    );
  }

  const params = await searchParams;
  const documents = listDocumentsForOrg(org.id);
  const members = listMembersForOrg(org.id);
  const offers = listOffersForOrg(org.id);
  const verificationQueue = listOrgVerificationQueue(org.id);
  const sharedOffers = listSharedOffersForOrg(org.id);
  const inactiveGrantsCount = countInactiveGrantsForOrg(org.id);
  const notifications = listNotificationsForUser(user.id);
  const blacklistEntries = getActiveBlacklistForUser(user);
  const fraudReports = listFraudReportsForReporter(user.id);
  const auditCheck = verifyAuditChain(getDb());
  const issuers = members.filter((member) => member.is_authorized_issuer === 1);
  const latestDecision = getLatestApproval(org.id);
  const canIssue =
    membership.is_authorized_issuer && org.approval_status === "APPROVED";
  const unlinkedLetters = documents.filter((document) => !document.offer_id);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hiring team workspace"
        title={org.name}
        description="Official offers your organization published, and the letters it issued for them."
        actions={
          <>
            <span
              className={
                org.approval_status === "APPROVED"
                  ? "ot-pill-ok"
                  : org.approval_status === "PENDING"
                    ? "ot-pill-warn"
                    : "ot-pill-neutral"
              }
            >
              <span className="size-1.5 rounded-full bg-current" />
              {org.approval_status === "APPROVED"
                ? "Verified Employer"
                : org.approval_status === "PENDING"
                  ? "Approval pending"
                  : "Suspended"}
            </span>
            <span className="ot-pill-neutral">
              {membership.is_authorized_issuer ? "Authorized issuer" : "Recruiter seat"}
            </span>
          </>
        }
      />

      <BlacklistBanner entries={blacklistEntries} />

      {params.issued ? (
        <StatusBanner tone="ok">
          <span className="font-medium">{params.issued} v1 published.</span>{" "}
          {params.issued === "OT-001"
            ? "Aisha Rahman can now open it under My offers."
            : "The candidate can now open it under My offers."}{" "}
          The version is immutable and the audit chain has a new entry.
        </StatusBanner>
      ) : null}

      {params.error ? (
        <StatusBanner tone="warn">
          {ISSUE_ERRORS[params.error] ??
            "The offer could not be published. Check the fields and try again."}
        </StatusBanner>
      ) : null}

      {org.approval_status !== "APPROVED" ? (
        <StatusBanner tone="warn">
          This organization is not approved yet. It can read its own records,
          but official issuance stays locked until a platform admin approves it.
          {latestDecision
            ? ` Last decision: ${latestDecision.decision.toLowerCase()} by ${latestDecision.decided_by_name}.`
            : ""}
        </StatusBanner>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Official offers" value={offers.length} hint="Issuer-confirmed records" />
        <Stat
          label="Versions published"
          value={offers.reduce((total, offer) => total + offer.version_count, 0)}
          hint="Append-only"
        />
        <Stat label="Letters in scope" value={documents.length} hint="Your organization only" />
        <Stat label="Authorized issuers" value={issuers.length} hint="Can publish versions" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section className="space-y-7">
          <div>
            <SectionTitle title="Official offers" hint="Current version per offer" />
            {offers.length === 0 ? (
              <EmptyState
                title="No official offers yet"
                body="Publish OT-001 with the form below. The record becomes the source of truth for every later comparison."
                note="Nothing is issued automatically"
              />
            ) : (
              <ul className="space-y-2.5">
                {offers.map((offer) => (
                  <li key={offer.id} className="ot-card p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="ot-mono text-[11px] text-muted">
                          {offer.reference} · v{offer.version_no ?? "?"} ·{" "}
                          {offer.version_count} version
                          {offer.version_count === 1 ? "" : "s"}
                        </p>
                        <h3 className="mt-1 text-[14.5px] font-semibold">
                          {offer.candidate_name}
                        </h3>
                        <p className="mt-0.5 text-[12px] text-muted">
                          {offer.candidate_email} · joining{" "}
                          {formatDate(offer.joining_date)} · issued{" "}
                          {formatDate(offer.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="ot-pill-neutral">{offer.status}</span>
                        {offer.ctc_total_paise ? (
                          <p className="mt-1.5 font-serif text-[18px] leading-none font-semibold">
                            {formatPaise(offer.ctc_total_paise)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-3 flex justify-end border-t border-line pt-3">
                      <Link href={`/hr/offers/${offer.id}`} className="ot-btn-ghost">
                        Open record
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <HrIssueOfferForm
            canIssue={canIssue}
            isAuthorizedIssuer={membership.is_authorized_issuer}
            hasOffers={offers.length > 0}
            unlinkedLettersCount={unlinkedLetters.length}
          />

          <div>
            <SectionTitle
              id="letters"
              title="Letters issued by this organization"
              hint={`${documents.length} record${documents.length === 1 ? "" : "s"}`}
            />
            {documents.length === 0 ? (
              <EmptyState
                title="No letters yet"
                body="A letter is attached when an official offer is published."
              />
            ) : (
              <ul className="space-y-2.5">
                {documents.map((document) => (
                  <li key={document.id} className="ot-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="ot-mono text-[11.5px]">
                          {document.reference ?? "Unlinked"} · {document.filename}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-muted">
                          {document.owner_name} · SHA-256{" "}
                          <span className="ot-mono">
                            {document.sha256.slice(0, 16)}…
                          </span>
                        </p>
                      </div>
                      <a
                        href={`/api/documents/${document.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="ot-btn-ghost"
                      >
                        Open <span aria-hidden>↗</span>
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <div className="ot-card p-4">
            <p className="ot-label">Organization</p>
            <dl className="mt-2 space-y-0">
              {[
                ["Legal name", org.name],
                ["Slug", org.slug],
                ["Website", org.website?.replace("https://", "") ?? "Not recorded"],
                ["Approval", org.approval_status],
                ["Your seat", membership.org_role],
                ["Issuer rights", membership.is_authorized_issuer ? "Yes" : "No"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-3 border-b border-line py-2 text-[12px] last:border-b-0"
                >
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {latestDecision ? (
            <div className="ot-card p-4">
              <p className="ot-label">Latest admin decision</p>
              <p className="mt-2 text-[12.5px] font-medium">
                {latestDecision.decision} · {latestDecision.decided_by_name}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {formatDateTime(latestDecision.created_at)}
              </p>
              <p className="mt-2 border-t border-line pt-2 text-[12px] leading-relaxed text-muted">
                “{latestDecision.reason}”
              </p>
            </div>
          ) : null}

          <div className="ot-card p-4">
            <p className="ot-label">Team</p>
            <ul className="mt-2 space-y-2">
              {members.map((member) => (
                <li key={member.id} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] font-medium">{member.name}</p>
                    <p className="text-[11px] text-muted">{member.org_role}</p>
                  </div>
                  {member.is_authorized_issuer ? (
                    <span className="ot-pill-ok">Issuer</span>
                  ) : (
                    <span className="ot-pill-neutral">Read only</span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <AuditChainVerifier
            initialValid={auditCheck.valid}
            initialEntries={auditCheck.entries}
          />

          <NotificationsPanel notifications={notifications} returnTo="/hr" />

          <div className="ot-card bg-paper/70 p-4">
            <p className="ot-label">Isolation check</p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Zephyr Systems is a separate organization. Daniel Vaz at Zephyr
              gets a <span className="ot-mono text-ink">403</span> when requesting
              a Nexora letter, and cannot publish against Nexora&apos;s reference.
            </p>
          </div>
        </aside>
      </div>

      <HrVerificationQueue
        queue={verificationQueue}
        orgApprovalStatus={org.approval_status}
        orgRole={membership.org_role}
        verifiedParam={params.verified}
        verifyErrorParam={params.verifyError}
      />

      <HrSharedOffersSection
        orgName={org.name}
        sharedOffers={sharedOffers}
        inactiveGrantsCount={inactiveGrantsCount}
        accessRequested={params.accessRequested}
        accessError={params.accessError}
      />

      <FraudReportSection
        reports={fraudReports}
        reportedFlag={params.reported === "1"}
        appealedFlag={params.appealed === "1"}
        reportError={params.reportError}
      />
    </div>
  );
}
