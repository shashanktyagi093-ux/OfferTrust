"use client";

import { useState } from "react";

interface ChainEntry {
  seq: number;
  action: string;
  entityType: string;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

interface VerifyResponse {
  valid: boolean;
  entries: number;
  brokenAtSeq: number | null;
  recent: ChainEntry[];
}

export function AuditChainVerifier({
  initialValid,
  initialEntries,
}: {
  initialValid: boolean;
  initialEntries: number;
}) {
  const [status, setStatus] = useState<VerifyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = status ? status.valid : initialValid;
  const entries = status ? status.entries : initialEntries;

  async function runVerification() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/audit/verify", { cache: "no-store" });
      if (!res.ok) {
        setError(`Check failed (${res.status})`);
      } else {
        const data = (await res.json()) as VerifyResponse;
        setStatus(data);
      }
    } catch {
      setError("Network error while verifying audit chain.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ot-card space-y-3 bg-paper/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="ot-label">Audit chain integrity</p>
        <span className={valid ? "ot-pill-ok" : "ot-pill-warn"}>
          {valid ? "Chain intact" : "Chain mismatch"}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-[12.5px]">
        <span className="font-medium">{entries} SHA-256 linked entries</span>
        <button
          type="button"
          onClick={runVerification}
          disabled={loading}
          className="ot-btn-ghost px-3 py-1 text-[11.5px]"
        >
          {loading ? "Verifying..." : "Verify ledger live"}
        </button>
      </div>

      {error ? <p className="text-[11.5px] text-warn">{error}</p> : null}

      {status ? (
        <div className="space-y-2 border-t border-line pt-2.5">
          <p className="text-[11px] font-medium text-verify">
            Recomputed all {status.entries} SHA-256 chain links from genesis —{" "}
            {status.valid ? "0 tampered rows." : `broken at #${status.brokenAtSeq}`}
          </p>
          <ul className="space-y-1.5">
            {status.recent.slice(0, 4).map((item) => (
              <li
                key={item.seq}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[10.5px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="ot-mono font-medium text-ink">
                    #{item.seq} · {item.action}
                  </span>
                  <span className="text-muted">{item.entityType}</span>
                </div>
                <p className="ot-mono mt-0.5 truncate text-muted">
                  hash: {item.entryHash.slice(0, 18)}… ← prev:{" "}
                  {item.prevHash.slice(0, 12)}…
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
