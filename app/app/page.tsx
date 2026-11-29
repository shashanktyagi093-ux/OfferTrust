import Link from "next/link";

import { OfferList } from "@/components/offer-list";
import { PageHeader, SectionTitle, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listOffersForCandidate, listUnlinkedDocumentsForOwner } from "@/lib/queries";
import { formatDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My offers - OfferTrust",
};

export default async function CandidateHome() {
  const user = await requireUser(["CANDIDATE"]);
  const offers = listOffersForCandidate(user.id);
  const unlinked = listUnlinkedDocumentsForOwner(user.id);
  const firstName = user.name.split(" ")[0];
  const letterName =
    offers.find((offer) => offer.filename)?.filename ??
    unlinked[0]?.filename ??
    "the letter";

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Candidate workspace"
        title={`Hello, ${firstName}.`}
        description="The letters you received, held privately until you decide otherwise. Opening one calls the server with your session - the file is never public."
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Offers received" value={offers.length} hint="Official records" />
        <Stat label="Pending verification" value={0} hint="Arrives in Phase 3" />
        <Stat label="Shared with recruiters" value={0} hint="Consent arrives in Phase 6" />
        <Stat label="Private documents" value={offers.filter((o) => o.document_id).length} hint="Local storage" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section>
          <SectionTitle
            title="My offers"
            hint="Newest first · fictional data"
          />
          <OfferList offers={offers} />

          {unlinked.length > 0 ? (
            <div className="mt-7">
              <SectionTitle
                title="Letters on file"
                hint="Not yet linked to an official record"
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
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                This is the copy you received. It becomes an official record
                once the issuing company publishes the offer - then it appears
                under My offers with a version number.
              </p>
            </div>
          ) : null}
        </section>

        <aside className="space-y-4">
          <div className="ot-card p-4">
            <p className="ot-label">Access boundary</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Who can open{" "}
              <span className="ot-mono text-ink">{letterName}</span>:
            </p>

            <ul className="mt-3 space-y-0">
              {[
                { who: "You, Aisha Rahman", result: "200", ok: true },
                { who: "Nexora Labs HR (issuer)", result: "200", ok: true },
                { who: "Zephyr Systems recruiter", result: "403", ok: false },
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
              links. Run <span className="ot-mono">npm run check:phase1</span> to
              reproduce them.
            </p>
          </div>

          <div className="ot-card bg-paper/70 p-4">
            <p className="ot-label">Next on this screen</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Phase 5 adds the revised-offer timeline here: v1, v2, who
              published each version, and exactly what changed.
            </p>
            <Link href="/" className="ot-link mt-3 inline-block text-[12px]">
              Back to the overview
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
