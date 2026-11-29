"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { formatPaise } from "@/lib/money";
import type { CandidateOfferRow } from "@/lib/queries";

function formatBytes(bytes: number | null): string {
  if (!bytes) return "PDF";
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const STATUS_LABEL: Record<string, string> = {
  OFFERED: "Offered",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn",
  JOINED: "Joined",
};

export function OfferList({ offers }: { offers: CandidateOfferRow[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return offers;
    return offers.filter((offer) =>
      [offer.reference, offer.org_name, offer.role_title ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [offers, query]);

  return (
    <div>
      {offers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-paper/60 px-5 py-10 text-center">
          <p className="text-sm font-medium">No offers yet</p>
          <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-muted">
            When a company issues you an official offer, it appears here with
            its letter. Candidate uploads arrive in Phase 3.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-3">
            <label htmlFor="offer-search" className="sr-only">
              Search offers
            </label>
            <div className="relative flex-1">
              <svg
                viewBox="0 0 20 20"
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
                fill="none"
              >
                <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="m13.2 13.2 3.3 3.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <input
                id="offer-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by reference, company or role"
                className="ot-input pl-9"
              />
            </div>
            <span className="hidden shrink-0 text-[11.5px] text-muted sm:block">
              {filtered.length} of {offers.length}
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong bg-paper/60 px-5 py-10 text-center">
              <p className="text-sm font-medium">No offers match “{query}”</p>
              <p className="mt-1.5 text-[12.5px] text-muted">
                Try the reference or the company name.
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="ot-btn-ghost mt-4"
              >
                Clear search
              </button>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filtered.map((offer) => (
                <li key={offer.id} className="ot-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="ot-mono text-[11px] text-muted">
                        {offer.reference} · v{offer.version_no ?? 1}
                      </p>
                      <h3 className="mt-1 text-[15px] leading-snug font-semibold">
                        {offer.role_title ?? "Role not recorded"}
                      </h3>
                      <p className="mt-0.5 text-[12.5px] text-muted">
                        {offer.org_name} · Issued {formatDate(offer.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="ot-pill-neutral">
                        {STATUS_LABEL[offer.status] ?? offer.status}
                      </span>
                      {offer.ctc_total_paise ? (
                        <>
                          <p className="mt-1.5 font-serif text-[19px] leading-none font-semibold">
                            {formatPaise(offer.ctc_total_paise)}
                          </p>
                          <p className="mt-1 text-[10px] tracking-wide text-muted uppercase">
                            total CTC
                          </p>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                    <p className="text-[11px] text-muted">
                      {offer.joining_date
                        ? `Joining ${formatDate(offer.joining_date)} · `
                        : ""}
                      private PDF · {formatBytes(offer.byte_size)}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/app/offers/${offer.id}`} className="ot-btn-ghost">
                        View record
                      </Link>
                      {offer.document_id ? (
                        <a
                          href={`/api/documents/${offer.document_id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="ot-btn-ghost"
                        >
                          Open letter
                          <span aria-hidden>↗</span>
                        </a>
                      ) : (
                        <span className="text-[11.5px] text-muted">
                          Letter not attached
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
