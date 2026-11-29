"use client";

import { useMemo, useState } from "react";

import type { TransparencyAnalytics } from "@/lib/transparency";

type SortBy = "offers" | "avg" | "company";

export function TransparencyDashboard({
  analytics,
  minGroupSize,
}: {
  analytics: TransparencyAnalytics;
  minGroupSize: number;
}) {
  const [query, setQuery] = useState("");
  const [hideSuppressed, setHideSuppressed] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("offers");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = analytics.benchmarks.filter((row) => {
      if (hideSuppressed && row.suppressed) return false;
      if (!q) return true;
      return (
        row.org_name.toLowerCase().includes(q) ||
        row.role_title.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "avg") {
        return (b.avg_ctc_paise ?? -1) - (a.avg_ctc_paise ?? -1);
      }
      if (sortBy === "company") {
        return a.org_name.localeCompare(b.org_name);
      }
      return b.offer_count - a.offer_count || a.org_name.localeCompare(b.org_name);
    });
  }, [analytics.benchmarks, hideSuppressed, query, sortBy]);

  const maxVisibleCtc = useMemo(() => {
    const vals = filtered
      .map((r) => r.max_ctc_paise ?? 0)
      .filter((v) => v > 0);
    return vals.length > 0 ? Math.max(...vals) : 1;
  }, [filtered]);

  const totalLifecycle = analytics.statusDistribution.reduce(
    (sum, s) => sum + s.count,
    0,
  );
  const { verificationHealth } = analytics;
  const totalSubmissions =
    verificationHealth.verified +
    verificationHealth.pending +
    verificationHealth.rejected +
    verificationHealth.expired;

  return (
    <div className="space-y-8">
      {/* Top Aggregate KPIs */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="ot-card p-4">
          <p className="ot-label">Approved offers</p>
          <p className="mt-2 font-serif text-2xl font-semibold">
            {analytics.totalApprovedOffers}
          </p>
          <p className="mt-1 text-[11.5px] text-muted">Issuer-confirmed</p>
        </div>
        <div className="ot-card p-4">
          <p className="ot-label">Participating companies</p>
          <p className="mt-2 font-serif text-2xl font-semibold">
            {analytics.approvedCompaniesCount}
          </p>
          <p className="mt-1 text-[11.5px] text-muted">Approved issuers</p>
        </div>
        <div className="ot-card p-4">
          <p className="ot-label">Campus avg CTC</p>
          <p className="mt-2 font-serif text-2xl font-semibold text-verify">
            {analytics.overallAvgCtc ?? "Suppressed"}
          </p>
          <p className="mt-1 text-[11.5px] text-muted">
            {analytics.overallAvgCtc
              ? "Across approved offers"
              : `Requires ≥ ${minGroupSize} offers`}
          </p>
        </div>
        <div className="ot-card p-4">
          <p className="ot-label">Letters audited</p>
          <p className="mt-2 font-serif text-2xl font-semibold">
            {totalSubmissions}
          </p>
          <p className="mt-1 text-[11.5px] text-muted">
            {verificationHealth.duplicates} duplicate flagged
          </p>
        </div>
      </div>

      {/* Visual Analytics Row: Lifecycle + Verification Health */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="ot-card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <p className="ot-label">Offer lifecycle distribution</p>
            <span className="ot-mono text-[11px] text-muted">
              {totalLifecycle} total
            </span>
          </div>
          <div className="space-y-2.5">
            {analytics.statusDistribution.map((item) => {
              const pct =
                totalLifecycle > 0
                  ? Math.round((item.count / totalLifecycle) * 100)
                  : 0;
              return (
                <div key={item.status} className="space-y-1">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-medium text-ink">{item.status}</span>
                    <span className="ot-mono text-muted">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-soft">
                    <div
                      className="h-full rounded-full bg-verify transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ot-card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <p className="ot-label">Verification &amp; fraud integrity</p>
            <span className="ot-mono text-[11px] text-muted">
              {`${totalSubmissions} submissions · ${analytics.fraudStats.fraudCatchRatePct}% flagged · ${analytics.fraudStats.blacklistedCount} blacklisted`}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              {
                label: "Verified authentic",
                value: verificationHealth.verified,
                tone: "bg-verify-soft/60 text-verify",
              },
              {
                label: "Pending review",
                value: verificationHealth.pending,
                tone: "bg-warn-soft/70 text-warn",
              },
              {
                label: "Rejected / tampered",
                value: verificationHealth.rejected,
                tone: "bg-warn-soft text-warn",
              },
              {
                label: "Duplicates caught",
                value: verificationHealth.duplicates,
                tone: "bg-neutral-soft text-ink",
              },
            ].map((card) => (
              <div key={card.label} className={`rounded-xl p-3 ${card.tone}`}>
                <p className="text-[11px] font-medium opacity-85">{card.label}</p>
                <p className="mt-1 font-serif text-xl font-semibold">
                  {card.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Filter Toolbar & Compensation Range Visualization */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-[20px] font-semibold">
              Company &amp; role compensation bands
            </h2>
            <p className="text-[12px] text-muted">
              Minimum group size: {minGroupSize} offers · groups below{" "}
              {minGroupSize} stay suppressed to protect candidate privacy
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter company or role..."
              aria-label="Filter company or role"
              className="ot-input w-48 py-1.5 text-[12.5px]"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              aria-label="Sort benchmarks"
              className="ot-input w-auto py-1.5 text-[12.5px]"
            >
              <option value="offers">Sort: Most offers</option>
              <option value="avg">Sort: Highest Avg CTC</option>
              <option value="company">Sort: Company A–Z</option>
            </select>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-[12px] text-muted">
              <input
                type="checkbox"
                checked={hideSuppressed}
                onChange={(e) => setHideSuppressed(e.target.checked)}
                className="size-3.5 accent-ink"
              />
              Hide suppressed
            </label>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="ot-card p-6 text-center text-[13px] text-muted">
            No matching benchmark groups found.
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="hidden grid-cols-[1.3fr_1.3fr_0.5fr_1.9fr] gap-4 border-b border-line bg-paper/70 px-4 py-2.5 text-[10.5px] tracking-wide text-muted uppercase sm:grid">
              <span>Company</span>
              <span>Role</span>
              <span className="text-right">Offers</span>
              <span>Verified CTC Range (Min · Avg · Max)</span>
            </div>
            <ul>
              {filtered.map((row) => {
                const minPct =
                  !row.suppressed && row.min_ctc_paise
                    ? Math.round((row.min_ctc_paise / maxVisibleCtc) * 100)
                    : 0;
                const maxPct =
                  !row.suppressed && row.max_ctc_paise
                    ? Math.round((row.max_ctc_paise / maxVisibleCtc) * 100)
                    : 0;
                const avgPct =
                  !row.suppressed && row.avg_ctc_paise
                    ? Math.round((row.avg_ctc_paise / maxVisibleCtc) * 100)
                    : 0;

                return (
                  <li
                    key={`${row.org_name}-${row.role_title}`}
                    className="grid gap-3 border-b border-line px-4 py-3.5 text-[13px] last:border-b-0 sm:grid-cols-[1.3fr_1.3fr_0.5fr_1.9fr] sm:items-center sm:gap-4"
                  >
                    <span className="font-medium text-ink">{row.org_name}</span>
                    <span className="text-muted">{row.role_title}</span>
                    <span className="ot-mono sm:text-right">
                      {row.offer_count}
                    </span>

                    {row.suppressed ? (
                      <div className="flex items-center gap-2 text-[12px] text-muted">
                        <span className="ot-pill-neutral">
                          Suppressed (&lt; {minGroupSize} offers)
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                          <span className="ot-mono text-muted">
                            {row.min_ctc} – {row.max_ctc}
                          </span>
                          <span className="ot-mono font-semibold text-verify">
                            Avg {row.avg_ctc}
                          </span>
                        </div>
                        <div className="relative h-2.5 w-full rounded-full bg-neutral-soft">
                          <div
                            className="absolute top-0 bottom-0 rounded-full bg-verify/35"
                            style={{
                              left: `${minPct}%`,
                              width: `${Math.max(6, maxPct - minPct)}%`,
                            }}
                          />
                          <div
                            className="absolute -top-0.5 h-3.5 w-1.5 -translate-x-1/2 rounded-full bg-verify"
                            style={{ left: `${avgPct}%` }}
                            title={`Average: ${row.avg_ctc}`}
                          />
                        </div>
                        <p className="ot-mono text-[11px] text-muted">
                          {`Fixed avg ${row.avg_fixed_ctc ?? "—"} · Variable avg ${row.avg_variable_ctc ?? "—"}`}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
