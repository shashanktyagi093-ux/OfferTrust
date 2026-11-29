import Link from "next/link";
import { notFound } from "next/navigation";

import { OfferTerms } from "@/components/offer-terms";
import { PageHeader, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getOfferDetail } from "@/lib/offers";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function CandidateOfferDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser(["CANDIDATE"]);
  const { id } = await params;
  const offer = getOfferDetail(id);

  // A candidate must not be able to tell whether someone else's offer exists.
  if (!offer || offer.candidate_id !== user.id) notFound();

  const current =
    offer.versions.find((version) => version.id === offer.current_version_id) ??
    offer.versions.at(-1);

  if (!current) notFound();

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Official offer record"
        title={`${offer.reference} · v${current.version_no}`}
        description={`${offer.org_name} issued this record to ${offer.candidate_name}. The terms below are the issuer's own version, not a candidate upload.`}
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
          <SectionTitle
            title="Version history"
            hint={`${offer.versions.length} published version${offer.versions.length === 1 ? "" : "s"}`}
          />
          <ol className="space-y-2.5">
            {[...offer.versions].reverse().map((version) => (
              <li
                key={version.id}
                className="ot-card flex flex-wrap items-start justify-between gap-3 p-4"
              >
                <div>
                  <p className="ot-mono text-[11px] text-muted">
                    v{version.version_no}
                    {version.id === offer.current_version_id ? " · current" : " · historical"}
                  </p>
                  <p className="mt-1 text-[13.5px] font-medium">
                    {version.role_title}
                  </p>
                  <p className="text-[11.5px] text-muted">
                    Published by {version.issued_by_name} ·{" "}
                    {formatDateTime(version.issued_at)}
                  </p>
                </div>
                <span
                  className={
                    version.id === offer.current_version_id
                      ? "ot-pill-ok"
                      : "ot-pill-neutral"
                  }
                >
                  {version.id === offer.current_version_id ? "Current" : "Superseded"}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Versions are append-only. A revision is published as a new version
            and the record points at it; older versions stay readable.
          </p>
        </section>

        <aside className="space-y-4">
          <div className="ot-card p-4">
            <p className="ot-label">Provenance</p>
            <dl className="mt-2 space-y-0">
              {[
                ["Issuer", offer.org_name],
                ["Published by", current.issued_by_name],
                ["Published at", formatDateTime(current.issued_at)],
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
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              SHA-256 over the version terms plus the letter fingerprint. If any
              term is edited in the database, this no longer matches.
            </p>
          </div>

          <div className="ot-card bg-paper/70 p-4">
            <p className="ot-label">Your copy</p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Phase 3 adds your own upload beside this official version, so the
              two can be compared line by line.
            </p>
            <Link href="/app" className="ot-link mt-3 inline-block text-[12px]">
              Back to my offers
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
