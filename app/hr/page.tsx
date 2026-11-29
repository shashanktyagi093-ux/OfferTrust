import Link from "next/link";

import { PageHeader, EmptyState, SectionTitle, Stat } from "@/components/ui";
import { primaryMembership, requireUser } from "@/lib/auth";
import { formatPaise } from "@/lib/money";
import { listOffersForOrg } from "@/lib/offers";
import {
  getLatestApproval,
  getOrganization,
  listDocumentsForOrg,
  listMembersForOrg,
} from "@/lib/queries";
import { formatDate, formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Hiring team - OfferTrust",
};

const ISSUE_ERRORS: Record<string, string> = {
  NOT_AUTHORIZED:
    "Only an authorized issuer at this organization can publish an offer.",
  ORG_NOT_APPROVED:
    "This organization is not approved yet, so issuance is locked.",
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
  searchParams: Promise<{ error?: string; issued?: string }>;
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
                ? "Organization approved"
                : org.approval_status === "PENDING"
                  ? "Approval pending"
                  : "Suspended"}
            </span>
            {membership.is_authorized_issuer ? (
              <span className="ot-pill-neutral">Authorized issuer</span>
            ) : (
              <span className="ot-pill-neutral">Recruiter seat</span>
            )}
          </>
        }
      />

      {params.issued ? (
        <div
          role="status"
          className="rounded-xl border border-verify/25 bg-verify-soft px-4 py-3 text-[12.5px] leading-relaxed text-verify"
        >
          <span className="font-medium">{params.issued} v1 published.</span>{" "}
          {params.issued === "OT-001"
            ? "Aisha Rahman can now open it under My offers."
            : "The candidate can now open it under My offers."}{" "}
          The version is immutable and the audit chain has a new entry.
        </div>
      ) : null}

      {params.error ? (
        <div
          role="alert"
          className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-[12.5px] leading-relaxed text-warn"
        >
          {ISSUE_ERRORS[params.error] ??
            "The offer could not be published. Check the fields and try again."}
        </div>
      ) : null}

      {org.approval_status !== "APPROVED" ? (
        <div className="rounded-xl border border-warn/25 bg-warn-soft px-4 py-3 text-[12.5px] leading-relaxed text-warn">
          This organization is not approved yet. It can read its own records,
          but official issuance stays locked until a platform admin approves it.
          {latestDecision
            ? ` Last decision: ${latestDecision.decision.toLowerCase()} by ${latestDecision.decided_by_name}.`
            : ""}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Official offers" value={offers.length} hint="Issuer-confirmed records" />
        <Stat label="Versions published" value={offers.reduce((total, offer) => total + offer.version_count, 0)} hint="Append-only" />
        <Stat label="Letters in scope" value={documents.length} hint="Your organization only" />
        <Stat label="Authorized issuers" value={issuers.length} hint="Can publish versions" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section className="space-y-7">
          <div>
            <SectionTitle
              title="Official offers"
              hint="Current version per offer"
            />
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

          <div>
            <SectionTitle
              id="issue"
              title="Publish an official offer"
              hint="Version 1 · immutable"
            />
            {canIssue ? (
              <details
                className="ot-card overflow-hidden"
                open={offers.length === 0}
              >
                <summary className="cursor-pointer list-none px-4 py-3 text-[13px] font-medium marker:hidden">
                  <span className="flex items-center justify-between gap-3">
                    <span>New offer record</span>
                    <span className="text-[11px] font-normal text-muted">
                      {unlinkedLetters.length} unlinked letter
                      {unlinkedLetters.length === 1 ? "" : "s"} on file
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
                    The letter on file for this candidate is attached
                    automatically. Total CTC is computed as fixed + variable +
                    bonus + equity, stored in paise.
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
                  membership.is_authorized_issuer
                    ? "This organization needs approval from a platform admin before it can publish offers."
                    : "Your seat is read-only. Ask an authorized issuer at this organization to publish the record."
                }
              />
            )}
          </div>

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
    </div>
  );
}
