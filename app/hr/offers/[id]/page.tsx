import Link from "next/link";
import { notFound } from "next/navigation";

import { OfferTerms } from "@/components/offer-terms";
import { PageHeader, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAuditForEntity } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { getOfferDetail } from "@/lib/offers";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HrOfferDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser(["HR"]);
  const { id } = await params;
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
            <span className="ot-pill-neutral">{offer.status}</span>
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

      <OfferTerms version={current} />

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section>
          <SectionTitle title="Published versions" hint="Newest first" />
          <ol className="space-y-2.5">
            {[...offer.versions].reverse().map((version) => (
              <li key={version.id} className="ot-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="ot-mono text-[11px] text-muted">
                      v{version.version_no} ·{" "}
                      {version.id === offer.current_version_id
                        ? "current"
                        : "historical"}
                    </p>
                    <p className="mt-1 text-[13.5px] font-medium">
                      {version.role_title}
                    </p>
                    <p className="text-[11.5px] text-muted">
                      {version.issued_by_name} · {formatDateTime(version.issued_at)}
                    </p>
                  </div>
                  <span
                    className={
                      version.id === offer.current_version_id
                        ? "ot-pill-ok"
                        : "ot-pill-neutral"
                    }
                  >
                    {version.id === offer.current_version_id
                      ? "Current"
                      : "Superseded"}
                  </span>
                </div>
                <p className="ot-mono mt-2 border-t border-line pt-2 text-[10px] break-all text-muted">
                  {version.content_hash}
                </p>
              </li>
            ))}
          </ol>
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
