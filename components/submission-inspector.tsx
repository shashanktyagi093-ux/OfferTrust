"use client";

import { useState } from "react";

import type { IntegrityAssessment } from "@/lib/ai-inspector";
import type { ExtractedEvidence } from "@/lib/extractor";
import type { DiscrepancyExplanation } from "@/lib/gemini-explainer";

type Tab = "diff" | "signals" | "evidence";

export function SubmissionInspector({
  submissionId,
  assessment,
  evidence,
}: {
  submissionId: string;
  assessment: IntegrityAssessment;
  evidence: ExtractedEvidence[];
}) {
  const [tab, setTab] = useState<Tab>("diff");
  const [highlightedField, setHighlightedField] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<DiscrepancyExplanation | null>(
    null,
  );
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  const badgeClass =
    assessment.verdict === "DISCREPANCIES_FOUND"
      ? "bg-warn-soft text-warn border-warn/30"
      : assessment.verdict === "ISSUER_CONFIRMATION_REQUIRED" ||
          assessment.verdict === "NEEDS_MANUAL_REVIEW"
        ? "bg-warn-soft/70 text-warn border-warn/25"
        : "bg-verify-soft text-verify border-verify/25";

  async function handleExplain() {
    setExplaining(true);
    setExplainError(null);
    try {
      const res = await fetch(`/api/hr/submissions/${submissionId}/explain`, {
        method: "POST",
      });
      if (!res.ok) {
        setExplainError(`Could not generate explanation (${res.status}).`);
      } else {
        setExplanation((await res.json()) as DiscrepancyExplanation);
      }
    } catch {
      setExplainError("Network error while generating explanation.");
    } finally {
      setExplaining(false);
    }
  }

  function jumpToSource(fieldLabel: string) {
    const map: Record<string, string> = {
      "Offer reference": "reference",
      "Candidate name": "candidate",
      "Fixed pay": "fixedPay",
      "Variable pay": "variablePay",
      "Total CTC": "ctcTotal",
      "Joining date": "joiningDate",
    };
    setHighlightedField(map[fieldLabel] ?? null);
    setTab("evidence");
  }

  return (
    <div className="space-y-3.5 rounded-2xl border border-line bg-paper/75 p-4">
      {/* Verdict header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold text-ink">
              Verification &amp; Evidence Inspector
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold ${badgeClass}`}
            >
              {assessment.verdictTitle}
            </span>
          </div>
          <p className="text-[13px] leading-relaxed text-muted">
            {assessment.summary}
          </p>
          <p className="ot-mono text-[11.5px] text-muted">
            Extractor: {assessment.engine}
            {assessment.durationMs !== null
              ? ` · ${assessment.durationMs} ms`
              : ""}
            {` · ${assessment.mismatchCount} mismatch · ${assessment.missingFieldsCount} missing`}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExplain}
          disabled={explaining}
          className="ot-btn-ghost shrink-0 text-[12.5px]"
        >
          {explaining ? "Explaining..." : "Explain this discrepancy"}
        </button>
      </div>

      {assessment.warnings.length > 0 ? (
        <div className="rounded-xl border border-warn/30 bg-warn-soft/50 px-3.5 py-2.5 text-[12.5px] text-warn">
          {assessment.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </div>
      ) : null}

      {explainError ? (
        <p className="text-[12.5px] text-warn">{explainError}</p>
      ) : null}

      {explanation ? (
        <div className="space-y-2 rounded-xl border border-line-strong bg-surface p-3.5 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">Discrepancy explanation</span>
            <span className="ot-mono text-[11px] text-muted">
              {explanation.provider}
            </span>
          </div>
          <p className="leading-relaxed text-ink">{explanation.explanation}</p>
          <p className="text-[12.5px] text-muted">
            <span className="font-medium text-ink">Next step:</span>{" "}
            {explanation.nextStep}
          </p>
          {explanation.passages.length > 0 ? (
            <ul className="space-y-1 border-t border-line pt-2">
              {explanation.passages.map((p) => (
                <li
                  key={`${p.field}-${p.excerpt}`}
                  className="ot-mono text-[11.5px] text-muted"
                >
                  [p.{p.page ?? "?"} · {p.field}] &ldquo;{p.excerpt}&rdquo;
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Interactive Inspector Tabs */}
      <div
        role="tablist"
        aria-label="Inspection views"
        className="flex flex-wrap gap-1.5 border-b border-line pb-2.5"
      >
        {(
          [
            ["diff", "Side-by-Side Diff"],
            ["signals", `Checks (${assessment.signals.length})`],
            ["evidence", `Source Evidence (${evidence.length})`],
          ] as Array<[Tab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            id={`inspector-tab-${submissionId}-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls={`inspector-panel-${submissionId}`}
            onClick={() => setTab(key)}
            className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
              tab === key
                ? "bg-ink text-white"
                : "border border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        id={`inspector-panel-${submissionId}`}
        role="tabpanel"
        aria-labelledby={`inspector-tab-${submissionId}-${tab}`}
      >
      {tab === "diff" ? (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="hidden grid-cols-[1fr_1fr_1fr_1.4fr] gap-3 border-b border-line bg-paper px-3.5 py-2 text-[11px] tracking-wide text-muted uppercase sm:grid">
            <span>Field</span>
            <span>Official Record</span>
            <span>Extracted PDF</span>
            <span>Source Evidence</span>
          </div>
          <ul>
            {assessment.comparisonRows.map((row) => (
              <li
                key={row.field}
                className={`grid gap-2 border-b border-line px-3.5 py-2.5 text-[12.5px] last:border-b-0 sm:grid-cols-[1fr_1fr_1fr_1.4fr] sm:items-center sm:gap-3 ${
                  row.match === false ? "bg-warn-soft/45" : ""
                }`}
              >
                <span className="font-medium text-ink">{row.field}</span>
                <span className="ot-mono text-verify">{row.officialValue}</span>
                <span
                  className={`ot-mono ${
                    row.match === false
                      ? "font-semibold text-warn"
                      : row.match === true
                        ? "text-ink"
                        : "text-muted"
                  }`}
                >
                  {row.claimedValue}
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="ot-mono truncate text-[11.5px] text-muted"
                    title={row.excerpt ?? ""}
                  >
                    {row.excerpt ? `[p.${row.page ?? "?"}] ${row.excerpt}` : "—"}
                  </span>
                  {row.excerpt ? (
                    <button
                      type="button"
                      onClick={() => jumpToSource(row.field)}
                      className="shrink-0 text-[11.5px] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                    >
                      View source
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "signals" ? (
        <ul className="space-y-2">
          {assessment.signals.map((sig) => (
            <li
              key={sig.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[12.5px]"
            >
              <div>
                <p className="font-medium text-ink">{sig.label}</p>
                <p className="mt-0.5 text-muted">{sig.detail}</p>
              </div>
              <span
                className={
                  sig.severity === "ok"
                    ? "ot-pill-ok shrink-0"
                    : "ot-pill-warn shrink-0"
                }
              >
                {sig.severity === "ok"
                  ? "Pass"
                  : sig.severity === "high"
                    ? "Mismatch"
                    : "Review"}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {tab === "evidence" ? (
        <div className="space-y-2">
          <p className="text-[12px] text-muted">
            Extractor: <span className="ot-mono">{assessment.engine}</span>
          </p>
          {evidence.length === 0 ? (
            <p className="rounded-xl border border-line bg-surface p-3 text-[12.5px] text-muted">
              No text clauses could be extracted from this PDF.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {evidence.map((ev) => {
                const isTarget = highlightedField === ev.field;
                return (
                  <li
                    key={`${ev.field}-${ev.page}-${ev.excerpt}`}
                    className={`ot-mono rounded-lg border px-3 py-2 text-[12px] ${
                      isTarget
                        ? "border-warn bg-warn-soft/60 text-ink"
                        : "border-line bg-surface text-muted"
                    }`}
                  >
                    <span className="font-semibold text-ink">
                      [p.{ev.page}] {ev.field}:
                    </span>{" "}
                    {ev.excerpt}
                    {ev.verification ? (
                      <span className="ml-2 text-[10.5px] opacity-75">
                        ({ev.verification})
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
      </div>
    </div>
  );
}
