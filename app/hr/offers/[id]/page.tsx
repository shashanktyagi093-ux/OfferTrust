import Link from "next/link";
import { notFound } from "next/navigation";

import { OfferTerms } from "@/components/offer-terms";
import { RevisionTimeline } from "@/components/revision-timeline";
import { PageHeader, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAuditForEntity } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { formatRupeesPlain } from "@/lib/money";
import { getOfferDetail } from "@/lib/offers";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HrOfferDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; revised?: string; error?: string }>;
}) {
  const user = await requireUser(["HR"]);
  const { id } = await params;
  const query = await searchParams;
  const offer = getOfferDetail(id);

  if (!offer) notFound();

  const memberOfOrg = user.memberships.some(
    (membership) => membership.org_id === offer.org_id,
  );
  if (!memberOfOrg) notFound();

  const current =
    offer.versions.find((version) => version.id === offer.current_version_id) ??
    offer.versions.at(-1);
  if (!current) notFound();

  const audit = listAuditForEntity(getDb(), "offer", offer.id).slice(-10).reverse();

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Official offer record"
        title={`${offer.reference} · v${current.version_no}`}
        description={`${offer.candidate_name} (${offer.candidate_email}) · ${offer.org_name}. This record is the source of truth for later comparisons.`}
        actions={
          <>
            <span className="ot-pill-neutral">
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
          <span className="font-semibold">{query.status}</span>.
        </div>
      ) : null}

      {query.revised ? (
        <div
          role="status"
          className="ot-card border-verify/30 bg-verify-soft/60 px-4 py-3 text-[13px] text-verify"
        >
          Published revision{" "}
          <span className="font-semibold">{query.revised}</span> and notified the
          candidate.
        </div>
      ) : null}

      {query.error ? (
        <div
          role="alert"
          className="ot-card border-warn/30 bg-warn-soft/70 px-4 py-3 text-[13px] text-warn"
        >
          {query.error === "ORG_BLACKLISTED"
            ? "Offer revisions are blocked while an active blacklist entry applies to this organization or issuer."
            : `Action failed (${query.error}).`}
        </div>
      ) : null}

      {offer.status === "OFFERED" || offer.status === "ACCEPTED" ? (
        <div className="ot-card flex flex-wrap items-center justify-between gap-4 p-4">
          <div>
            <p className="ot-label">HR lifecycle action</p>
            <p className="mt-1 text-[13px] text-muted">
              {offer.status === "ACCEPTED"
                ? `Candidate accepted v${offer.accepted_version_no ?? current.version_no}. Confirm once they join.`
                : "Offer is open with the candidate."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {offer.status === "ACCEPTED" ? (
              <form action={`/api/hr/offers/${offer.id}/status`} method="post">
                <input type="hidden" name="status" value="JOINED" />
                <button type="submit" className="ot-btn-primary">
                  Mark as Joined
                </button>
              </form>
            ) : null}
            {offer.status === "OFFERED" ? (
              <form action={`/api/hr/offers/${offer.id}/status`} method="post">
                <input type="hidden" name="status" value="WITHDRAWN" />
                <button type="submit" className="ot-btn-ghost">
                  Withdraw offer
                </button>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}

      <OfferTerms version={current} />

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section className="space-y-7">
          <div>
            <SectionTitle title="Revised offer timeline" hint="Newest first" />
            <RevisionTimeline
              versions={offer.versions}
              currentVersionId={offer.current_version_id}
              acceptedVersionId={offer.accepted_version_id}
              showHashes
            />
          </div>

          <div>
            <SectionTitle
              title={`Publish revision (v${current.version_no + 1})`}
              hint="Creates an immutable new version and updates the current pointer"
            />
            <form
              action={`/api/hr/offers/${offer.id}/revise`}
              method="post"
              className="ot-card space-y-4 p-5"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="rev-role" className="block text-[12px] font-medium">
                    Role title
                  </label>
                  <input
                    id="rev-role"
                    name="role_title"
                    type="text"
                    defaultValue={current.role_title}
                    className="ot-input mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="rev-joining" className="block text-[12px] font-medium">
                    Joining date
                  </label>
                  <input
                    id="rev-joining"
                    name="joining_date"
                    type="date"
                    defaultValue={current.joining_date}
                    className="ot-input mt-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="rev-fixed" className="block text-[12px] font-medium">
                    Fixed pay ({current.currency})
                  </label>
                  <input
                    id="rev-fixed"
                    name="fixed_pay"
                    type="text"
                    defaultValue={formatRupeesPlain(current.fixed_pay_paise)}
                    className="ot-input mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="rev-variable" className="block text-[12px] font-medium">
                    Variable pay ({current.currency})
                  </label>
                  <input
                    id="rev-variable"
                    name="variable_pay"
                    type="text"
                    defaultValue={formatRupeesPlain(current.variable_pay_paise)}
                    className="ot-input mt-1.5"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button type="submit" className="ot-btn-primary">
                  Publish v{current.version_no + 1}
                </button>
              </div>
            </form>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="ot-card p-4">
            <p className="ot-label">Audit trail</p>
            {audit.length === 0 ? (
              <p className="mt-2 text-[12px] text-muted">
                No entries recorded for this offer yet.
              </p>
            ) : (
              <ul className="mt-2 space-y-2.5">
                {audit.map((entry) => (
                  <li key={entry.id} className="border-b border-line pb-2.5 last:border-b-0">
                    <p className="ot-mono text-[10.5px] text-muted">
                      #{entry.seq} · {entry.action}
                    </p>
                    <p className="mt-0.5 text-[11.5px]">
                      {entry.actor_role} · {formatDateTime(entry.created_at)}
                    </p>
                    <p className="ot-mono mt-0.5 truncate text-[10px] text-muted">
                      {entry.entry_hash.slice(0, 24)}…
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Each entry hashes the previous one, so history cannot be edited
              without breaking the chain.
            </p>
          </div>

          <div className="ot-card bg-paper/70 p-4">
            <p className="ot-label">Next</p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Phase 5 lets this organization publish v2 and shows exactly what
              changed between versions.
            </p>
            <Link href="/hr" className="ot-link mt-3 inline-block text-[12px]">
              Back to the workspace
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
