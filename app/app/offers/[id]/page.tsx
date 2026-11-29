import Link from "next/link";
import { notFound } from "next/navigation";

import {
  ConsentShareBuilder,
  type SharePreviewValues,
} from "@/components/consent-share-builder";
import { OfferTerms } from "@/components/offer-terms";
import { ReceiptTokenPanel } from "@/components/receipt-token-panel";
import { RevisionTimeline } from "@/components/revision-timeline";
import { PageHeader, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import {
  listAccessRequestsForCandidate,
  listConsentGrantsForOffer,
  SHAREABLE_FIELD_LABELS,
} from "@/lib/consent";
import { formatPaise } from "@/lib/money";
import { getOfferDetail } from "@/lib/offers";
import { listOrganizations } from "@/lib/queries";
import { createConsentReceiptToken } from "@/lib/receipts";
import { listSubmissionsForOffer } from "@/lib/submissions";
import { formatDate, formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

function statusPillClass(status: string): string {
  if (status === "ACCEPTED" || status === "JOINED") return "ot-pill-ok";
  if (status === "DECLINED" || status === "WITHDRAWN") return "ot-pill-warn";
  return "ot-pill-neutral";
}

export default async function CandidateOfferDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    status?: string;
    uploaded?: string;
    error?: string;
    consentGranted?: string;
    consentRevoked?: string;
    consentError?: string;
  }>;
}) {
  const user = await requireUser(["CANDIDATE"]);
  const { id } = await params;
  const query = await searchParams;
  const offer = getOfferDetail(id);

  // A candidate must not be able to tell whether someone else's offer exists.
  if (!offer || offer.candidate_id !== user.id) notFound();

  const current =
    offer.versions.find((version) => version.id === offer.current_version_id) ??
    offer.versions.at(-1);

  if (!current) notFound();

  const submissions = listSubmissionsForOffer(offer.id, user.id);
  const grants = listConsentGrantsForOffer(offer.id, user.id);
  const recipientOrgs = listOrganizations()
    .filter((o) => o.id !== offer.org_id)
    .map((o) => ({ id: o.id, name: o.name }));
  const pendingRequests = listAccessRequestsForCandidate(user.id).filter(
    (r) => r.status === "PENDING",
  );
  const previewValuesByVersion: Record<string, SharePreviewValues> = {};
  for (const v of offer.versions) {
    previewValuesByVersion[v.id] = {
      existence_only: "Verified offer held on OfferTrust",
      company: offer.org_name,
      role_title: v.location ? `${v.role_title} (${v.location})` : v.role_title,
      ctc_total: formatPaise(v.ctc_total_paise),
      fixed_pay: formatPaise(v.fixed_pay_paise),
      variable_pay: formatPaise(v.variable_pay_paise),
      joining_date: formatDate(v.joining_date),
      status: offer.status,
    };
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Official offer record"
        title={`${offer.reference} · v${current.version_no}`}
        description={`${offer.org_name} issued this record to ${offer.candidate_name}. Candidate response and document verification are tracked separately.`}
        actions={
          <>
            <span className={statusPillClass(offer.status)}>
              {offer.status}
              {offer.accepted_version_no ? ` · v${offer.accepted_version_no}` : ""}
            </span>
            {offer.document ? (
              <a
                href={`/api/documents/${offer.document.id}`}
                target="_blank"
                rel="noreferrer"
                className="ot-btn-ghost"
              >
                Open letter <span aria-hidden>↗</span>
              </a>
            ) : null}
          </>
        }
      />

      {query.status ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
        >
          Offer status updated to{" "}
          <span className="font-semibold">{query.status}</span>
          {offer.accepted_version_no
            ? ` (recorded against v${offer.accepted_version_no})`
            : ""}
          .
        </div>
      ) : null}

      {query.uploaded === "1" ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
        >
          Your letter copy was uploaded and marked{" "}
          <span className="font-semibold">Pending Verification</span>.
        </div>
      ) : null}

      {query.error ? (
        <div
          role="alert"
          className="ot-card border-warn/30 bg-warn-soft/70 px-4 py-3 text-[13px] text-warn"
        >
          Action could not be completed ({query.error}).
        </div>
      ) : null}

      {query.consentGranted === "1" ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
        >
          Selective access granted. Only the checked fields are visible to the
          recipient organization.
        </div>
      ) : null}

      {query.consentRevoked === "1" ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
        >
          Consent grant revoked immediately.
        </div>
      ) : null}

      {query.consentError ? (
        <div
          role="alert"
          className="ot-card border-warn/30 bg-warn-soft/70 px-4 py-3 text-[13px] text-warn"
        >
          Could not update consent ({query.consentError}).
        </div>
      ) : null}

      {/* Candidate response actions */}
      <div className="ot-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="ot-label">Your response</p>
          <p className="mt-1 text-[14px] font-medium">
            Current status: <span className="ot-mono">{offer.status}</span>
            {offer.accepted_version_no
              ? ` (accepted v${offer.accepted_version_no})`
              : ""}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            Accepting a version records your response against v
            {current.version_no}; it never marks an uploaded letter verified.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {offer.status === "OFFERED" ? (
            <>
              <form action={`/api/app/offers/${offer.id}/status`} method="post">
                <input type="hidden" name="status" value="ACCEPTED" />
                <input type="hidden" name="version_id" value={current.id} />
                <button type="submit" className="ot-btn-primary">
                  Accept v{current.version_no}
                </button>
              </form>
              <form action={`/api/app/offers/${offer.id}/status`} method="post">
                <input type="hidden" name="status" value="DECLINED" />
                <button type="submit" className="ot-btn-ghost">
                  Decline offer
                </button>
              </form>
            </>
          ) : null}

          {offer.status === "ACCEPTED" ? (
            <form action={`/api/app/offers/${offer.id}/status`} method="post">
              <input type="hidden" name="status" value="WITHDRAWN" />
              <button type="submit" className="ot-btn-ghost">
                Withdraw acceptance
              </button>
            </form>
          ) : null}
        </div>
      </div>

      <OfferTerms version={current} />

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section className="space-y-7">
          <div>
            <SectionTitle
              title="Version history &amp; revised timeline"
              hint={`${offer.versions.length} published version${offer.versions.length === 1 ? "" : "s"}`}
            />
            <RevisionTimeline
              versions={offer.versions}
              currentVersionId={offer.current_version_id}
              acceptedVersionId={offer.accepted_version_id}
            />
          </div>

          <div>
            <SectionTitle
              title="Your uploaded copies"
              hint="Tracked independently from official versions"
            />
            {submissions.length === 0 ? (
              <p className="ot-card p-4 text-[13px] text-muted">
                No candidate-uploaded PDF linked to {offer.reference} yet. You
                can upload one from{" "}
                <Link href="/app" className="ot-link">
                  My offers
                </Link>
                .
              </p>
            ) : (
              <ul className="space-y-2.5">
                {submissions.map((sub) => (
                  <li
                    key={sub.id}
                    className="ot-card flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="ot-mono text-[12px]">
                          {sub.filename}
                        </span>
                        <span className="ot-pill-warn">
                          {sub.verification_status === "PENDING_VERIFICATION"
                            ? "Pending Verification"
                            : sub.verification_status}
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] text-muted">
                        Uploaded {formatDateTime(sub.created_at)}
                      </p>
                    </div>
                    <a
                      href={`/api/documents/${sub.document_id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="ot-btn-ghost"
                    >
                      Open PDF <span aria-hidden>↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <div className="ot-card p-4">
            <p className="ot-label">Provenance</p>
            <dl className="mt-2 space-y-0">
              {[
                ["Issuer", offer.org_name],
                ["Published by", current.issued_by_name],
                ["Published at", formatDateTime(current.issued_at)],
                [
                  "Accepted version",
                  offer.accepted_version_no
                    ? `v${offer.accepted_version_no}`
                    : "Not accepted",
                ],
                ["Record created", formatDateTime(offer.created_at)],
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
            <p className="ot-label mt-3">Content hash</p>
            <p className="ot-mono mt-1 break-all text-[10.5px] text-muted">
              {current.content_hash}
            </p>
          </div>

          <div className="ot-card bg-paper/70 p-4">
            <p className="ot-label">Navigation</p>
            <Link href="/app" className="ot-link mt-2 inline-block text-[12px]">
              ← Back to my offers
            </Link>
          </div>
        </aside>
      </div>

      {/* Consent & Selective Sharing (Phase 6) */}
      <section className="space-y-5 border-t border-line pt-8">
        <SectionTitle
          title="Share selectively with another recruiter"
          hint="Version-pinned · time-bounded · revocable"
        />

        {recipientOrgs.length > 0 ? (
          <ConsentShareBuilder
            offerId={offer.id}
            versions={offer.versions.map((v) => ({
              id: v.id,
              version_no: v.version_no,
            }))}
            defaultVersionId={current.id}
            organizations={recipientOrgs}
            pendingRequests={pendingRequests}
            previewValuesByVersion={previewValuesByVersion}
          />
        ) : null}

        {grants.length > 0 ? (
          <div className="space-y-2.5">
            <p className="ot-label">Consent grants ({grants.length})</p>
            <ul className="space-y-2.5">
              {grants.map((grant) => {
                const isExpired = grant.expires_at <= new Date().toISOString();
                const isActive = !grant.revoked_at && !isExpired;
                const receiptToken = isActive
                  ? createConsentReceiptToken(grant.id, user.id)
                  : null;
                return (
                  <li
                    key={grant.id}
                    className="ot-card p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-medium">
                            {grant.recipient_org_name}
                          </span>
                          <span className="ot-mono text-[11px] text-muted">
                            v{grant.version_no}
                          </span>
                          <span
                            className={
                              isActive ? "ot-pill-ok" : "ot-pill-neutral"
                            }
                          >
                            {grant.revoked_at
                              ? "Revoked"
                              : isExpired
                                ? "Expired"
                                : "Active"}
                          </span>
                          {grant.is_superseded ? (
                            <span className="ot-pill-warn">
                              Superseded by newer version
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[12px] text-muted">
                          Fields:{" "}
                          {grant.allowed_fields
                            .map((f) => SHAREABLE_FIELD_LABELS[f])
                            .join(", ")}{" "}
                          · expires {formatDate(grant.expires_at)}
                        </p>
                      </div>

                      {isActive ? (
                        <form
                          action={`/api/app/consent/${grant.id}/revoke`}
                          method="post"
                        >
                          <button type="submit" className="ot-btn-ghost">
                            Revoke access
                          </button>
                        </form>
                      ) : null}
                    </div>

                    {receiptToken ? <ReceiptTokenPanel token={receiptToken} /> : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
