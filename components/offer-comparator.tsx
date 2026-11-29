"use client";

import { useState } from "react";

import type { CandidateOfferRow } from "@/lib/queries";
import type { CompensationBenchmarkRow } from "@/lib/transparency";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function formatPaiseClient(paise: number): string {
  return inr.format(paise / 100);
}

function parseRupeesInput(raw: string): number {
  const num = Number(raw.replace(/[,\s₹]/g, ""));
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : 0;
}

export function OfferComparator({
  offers,
  benchmarks,
}: {
  offers: CandidateOfferRow[];
  benchmarks: CompensationBenchmarkRow[];
}) {
  const [selectedId, setSelectedId] = useState(offers[0]?.id ?? "");
  const [compCompany, setCompCompany] = useState("Competing Offer");
  const [compFixed, setCompFixed] = useState("9,00,000");
  const [compVariable, setCompVariable] = useState("3,00,000");
  const [compBonus, setCompBonus] = useState("0");

  const active = offers.find((o) => o.id === selectedId) ?? offers[0];
  if (!active || active.ctc_total_paise === null) return null;

  const fixed = active.fixed_pay_paise ?? 0;
  const variable = active.variable_pay_paise ?? 0;
  const bonus = active.joining_bonus_paise ?? 0;
  const total = Math.max(1, active.ctc_total_paise);

  const fixedPct = Math.round((fixed / total) * 100);
  const varPct = Math.round((variable / total) * 100);
  const bonusPct = Math.max(0, 100 - fixedPct - varPct);
  const monthlyFixed = Math.round(fixed / 12);

  const compFixedPaise = parseRupeesInput(compFixed);
  const compVarPaise = parseRupeesInput(compVariable);
  const compBonusPaise = parseRupeesInput(compBonus);
  const compTotalPaise = Math.max(
    1,
    compFixedPaise + compVarPaise + compBonusPaise,
  );
  const compFixedPct = Math.round((compFixedPaise / compTotalPaise) * 100);
  const fixedDelta = fixed - compFixedPaise;

  const matchedBenchmark = benchmarks.find(
    (b) =>
      b.org_name.toLowerCase() === active.org_name.toLowerCase() &&
      b.role_title.toLowerCase() === (active.role_title ?? "").toLowerCase(),
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-serif text-[20px] font-semibold">
            Fixed vs. variable pay comparator
          </h2>
          <p className="text-[12.5px] text-muted">
            Evaluate guaranteed monthly cash vs performance-linked pay against a
            competing offer
          </p>
        </div>

        {offers.length > 1 ? (
          <select
            value={active.id}
            onChange={(e) => setSelectedId(e.target.value)}
            aria-label="Select verified offer"
            className="ot-input w-auto py-1.5 text-[12.5px]"
          >
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.reference} · {o.org_name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Verified Offer Breakdown */}
        <div className="ot-card space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="ot-label">
                Verified record · {active.reference}
              </p>
              <p className="mt-1 text-[15px] font-semibold">
                {active.org_name} — {active.role_title}
              </p>
            </div>
            <span className="ot-pill-ok">{`${fixedPct}% guaranteed`}</span>
          </div>

          <div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-neutral-soft">
              <div
                className="bg-verify transition-all"
                style={{ width: `${fixedPct}%` }}
                title={`Fixed: ${fixedPct}%`}
              />
              <div
                className="bg-amber-400 transition-all"
                style={{ width: `${varPct}%` }}
                title={`Variable: ${varPct}%`}
              />
              {bonusPct > 0 ? (
                <div
                  className="bg-indigo-400 transition-all"
                  style={{ width: `${bonusPct}%` }}
                  title={`Joining bonus: ${bonusPct}%`}
                />
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
              <span>
                <span className="inline-block size-2 rounded-full bg-verify mr-1" />
                Fixed {formatPaiseClient(fixed)} ({fixedPct}%)
              </span>
              <span>
                <span className="inline-block size-2 rounded-full bg-amber-400 mr-1" />
                Variable {formatPaiseClient(variable)} ({varPct}%)
              </span>
              {bonus > 0 ? (
                <span>
                  <span className="inline-block size-2 rounded-full bg-indigo-400 mr-1" />
                  Bonus {formatPaiseClient(bonus)}
                </span>
              ) : null}
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-2.5 text-[12.5px]">
            <div className="rounded-xl bg-paper p-3">
              <dt className="text-muted">Est. monthly fixed</dt>
              <dd className="mt-0.5 font-serif text-lg font-semibold text-ink">
                {formatPaiseClient(monthlyFixed)}/mo
              </dd>
            </div>
            <div className="rounded-xl bg-paper p-3">
              <dt className="text-muted">Campus role benchmark</dt>
              <dd className="mt-0.5 text-[13px] font-medium text-ink">
                {matchedBenchmark && !matchedBenchmark.suppressed
                  ? `Avg ${matchedBenchmark.avg_ctc} (${matchedBenchmark.offer_count} offers)`
                  : "Suppressed (< 2 offers)"}
              </dd>
            </div>
          </dl>
        </div>

        {/* Competing Offer Calculator */}
        <div className="ot-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="ot-label">Compare against competing offer</p>
            <span className="ot-mono text-[11px] text-muted">
              {`${compFixedPct}% guaranteed`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-[12px]">
            <div>
              <label htmlFor="comp_name" className="block font-medium">
                Label
              </label>
              <input
                id="comp_name"
                type="text"
                value={compCompany}
                onChange={(e) => setCompCompany(e.target.value)}
                className="ot-input mt-1 py-1.5 text-[12.5px]"
              />
            </div>
            <div>
              <label htmlFor="comp_fixed" className="block font-medium">
                Fixed pay (INR)
              </label>
              <input
                id="comp_fixed"
                type="text"
                value={compFixed}
                onChange={(e) => setCompFixed(e.target.value)}
                className="ot-input mt-1 py-1.5 text-[12.5px]"
              />
            </div>
            <div>
              <label htmlFor="comp_var" className="block font-medium">
                Variable pay (INR)
              </label>
              <input
                id="comp_var"
                type="text"
                value={compVariable}
                onChange={(e) => setCompVariable(e.target.value)}
                className="ot-input mt-1 py-1.5 text-[12.5px]"
              />
            </div>
            <div>
              <label htmlFor="comp_bonus" className="block font-medium">
                Joining bonus (INR)
              </label>
              <input
                id="comp_bonus"
                type="text"
                value={compBonus}
                onChange={(e) => setCompBonus(e.target.value)}
                className="ot-input mt-1 py-1.5 text-[12.5px]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-line bg-paper/75 p-3 text-[12.5px]">
            <p className="font-medium text-ink">
              {active.reference} guarantees{" "}
              <span
                className={
                  fixedDelta >= 0 ? "text-verify font-semibold" : "text-warn font-semibold"
                }
              >
                {fixedDelta === 0
                  ? "the same fixed pay as"
                  : fixedDelta > 0
                    ? `${formatPaiseClient(fixedDelta)}/yr more fixed pay than`
                    : `${formatPaiseClient(Math.abs(fixedDelta))}/yr less fixed pay than`}
              </span>{" "}
              {compCompany || "the comparison offer"} (Total:{" "}
              {formatPaiseClient(compFixedPaise + compVarPaise + compBonusPaise)}
              ).
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
