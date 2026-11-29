"use client";

import Link from "next/link";
import { useState } from "react";

export function ReceiptTokenPanel({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-line pt-2.5 text-[11.5px]">
      <span className="text-muted">Signed verification receipt:</span>
      <code className="ot-mono max-w-[200px] truncate rounded bg-neutral-soft px-2 py-0.5 text-[11px] text-ink">
        {token}
      </code>
      <button
        type="button"
        onClick={copyToken}
        className="text-[11.5px] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
      >
        {copied ? "Copied!" : "Copy token"}
      </button>
      <Link
        href={`/verify?token=${encodeURIComponent(token)}`}
        className="text-[11.5px] font-medium text-verify underline decoration-verify/40 underline-offset-4 hover:decoration-verify"
      >
        Verify receipt →
      </Link>
    </div>
  );
}
