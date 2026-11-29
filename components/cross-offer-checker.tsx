"use client";

import { useState } from "react";
import type { CrossOfferCheckResult } from "@/lib/consent";

export function CrossOfferChecker({
  defaultEmail = "aisha@demo.offertrust",
}: {
  defaultEmail?: string;
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [checkedEmail, setCheckedEmail] = useState(defaultEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CrossOfferCheckResult | null>(null);

  async function handleCheck(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/hr/cross-check?email=${encodeURIComponent(trimmed)}`,
        { credentials: "same-origin" },
      );
      if (!response.ok) {
        setError(await response.text());
        setResult(null);
        return;
      }
      const data = (await response.json()) as CrossOfferCheckResult;
      setCheckedEmail(trimmed);
      setResult(data);
    } catch {
      setError("Could not reach the cross-offer verification service.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ot-card space-y-3.5 p-4">
      <div>
        <p className="ot-label">Cross-offer verification lookup</p>
        <p className="mt-1 text-[12px] text-muted">
          Check candidate-consented competing offer facts. Unconsented offer
          counts and terms remain strictly hidden.
        </p>
      </div>

      <form onSubmit={handleCheck} className="flex flex-wrap gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder="candidate@example.edu"
          aria-label="Candidate email for cross-offer check"
          className="ot-input flex-1 min-w-[200px]"
        />
        <button
          type="submit"
          disabled={loading}
          className="ot-btn-secondary shrink-0"
        >
          {loading ? "Checking…" : "Run cross-offer check"}
        </button>
      </form>

      {error ? (
        <p role="alert" className="text-[12px] text-warn">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="rounded-lg border border-line bg-paper p-3.5 space-y-2.5 text-[12.5px]">
          {!result.candidateFound ? (
            <p className="text-muted">
              {result.message || `No registered candidate found for ${checkedEmail}.`}
            </p>
          ) : !result.hasActiveConsent ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-ink">
                  {result.candidateName ?? checkedEmail} · Consent required
                </p>
                <span className="ot-pill-warn">Consent required</span>
              </div>
              <p className="text-muted">{result.message}</p>
              {result.hasPendingRequest ? (
                <p className="ot-pill-neutral">
                  Access request pending with candidate
                </p>
              ) : (
                <form action="/api/hr/access-requests" method="post">
                  <input
                    type="hidden"
                    name="candidate_email"
                    value={checkedEmail}
                  />
                  <input
                    type="hidden"
                    name="purpose"
                    value="Verify competing offer before final compensation call"
                  />
                  <button type="submit" className="ot-btn-primary">
                    Request candidate consent →
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-ink">
                  {result.candidateName ?? checkedEmail} · Verified cross-offer share
                </p>
                <span className="ot-pill-ok">
                  {result.sharedOffers.length} shared offer
                  {result.sharedOffers.length === 1 ? "" : "s"}
                </span>
              </div>
              <ul className="space-y-2">
                {result.sharedOffers.map((item) => (
                  <li
                    key={item.grant_id}
                    className="rounded-lg border border-line bg-white p-3 space-y-1.5"
                  >
                    <p className="ot-mono text-[11px] text-muted">
                      {item.offer_reference} · v{item.version_no}
                    </p>
                    {item.existence_only ? (
                      <p className="font-medium text-ink">
                        Holds a verified offer (details withheld)
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                      {item.company ? (
                        <span>
                          <span className="text-muted">Company:</span>{" "}
                          <span className="font-medium">{item.company}</span>
                        </span>
                      ) : null}
                      {item.role_title ? (
                        <span>
                          <span className="text-muted">Role:</span>{" "}
                          <span className="font-medium">{item.role_title}</span>
                        </span>
                      ) : null}
                      {item.ctc_total ? (
                        <span>
                          <span className="text-muted">CTC:</span>{" "}
                          <span className="font-medium">{item.ctc_total}</span>
                        </span>
                      ) : null}
                      {item.fixed_pay ? (
                        <span>
                          <span className="text-muted">Fixed:</span>{" "}
                          <span className="font-medium">{item.fixed_pay}</span>
                        </span>
                      ) : null}
                      {item.variable_pay ? (
                        <span>
                          <span className="text-muted">Variable:</span>{" "}
                          <span className="font-medium">
                            {item.variable_pay}
                          </span>
                        </span>
                      ) : null}
                      {item.status ? (
                        <span>
                          <span className="text-muted">Status:</span>{" "}
                          <span className="font-medium">{item.status}</span>
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
