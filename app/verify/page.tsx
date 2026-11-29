import Link from "next/link";

import { PageHeader } from "@/components/ui";
import { verifyConsentReceiptToken } from "@/lib/receipts";
import { formatDate, formatDateTime } from "@/lib/time";
import { SHAREABLE_FIELD_LABELS } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Verify receipt - OfferTrust",
};

export default async function VerifyReceiptPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = (params.token ?? "").trim();
  const result = token ? verifyConsentReceiptToken(token) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader
        eyebrow="Cryptographic verification"
        title="Verify an OfferTrust receipt"
        description="Paste a candidate-issued signed verification receipt to confirm its HMAC-SHA256 signature, issuer version hash, and live revocation status. Only candidate-permitted fields appear."
      />

      <form action="/verify" method="get" className="ot-card space-y-3 p-5">
        <label htmlFor="token" className="block text-[12px] font-medium">
          Signed verification token
        </label>
        <div className="flex flex-wrap gap-2.5">
          <input
            id="token"
            name="token"
            type="text"
            defaultValue={token}
            required
            placeholder="Paste signed token (payload.signature)"
            className="ot-input ot-mono flex-1 text-[12px]"
          />
          <button type="submit" className="ot-btn-primary">
            Verify signature
          </button>
        </div>
      </form>

      {result && !result.ok ? (
        <div
          role="alert"
          className="ot-card space-y-2 border-warn/40 bg-warn-soft/70 p-5"
        >
          <div className="flex items-center gap-2">
            <span className="ot-pill-warn">{result.code}</span>
            <h2 className="text-[15px] font-semibold text-warn">
              Receipt not valid
            </h2>
          </div>
          <p className="text-[13.5px] leading-relaxed text-ink">
            {result.message}
          </p>
        </div>
      ) : null}

      {result && result.ok ? (
        <div className="ot-card space-y-5 border-verify/35 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="ot-pill-ok">HMAC-SHA256 Verified</span>
                {result.receipt.isSuperseded ? (
                  <span className="ot-pill-warn">
                    v{result.receipt.versionNo} superseded by newer version
                  </span>
                ) : (
                  <span className="ot-pill-neutral">
                    v{result.receipt.versionNo} · Current
                  </span>
                )}
              </div>
              <h2 className="mt-2 font-serif text-2xl font-semibold">
                {result.receipt.offerReference} · {result.receipt.candidateName}
              </h2>
              <p className="mt-1 text-[12.5px] text-muted">
                Authorized for{" "}
                <strong className="text-ink">
                  {result.receipt.recipientOrgName}
                </strong>{" "}
                until {formatDate(result.receipt.expiresAt)}
              </p>
            </div>
          </div>

          <div>
            <p className="ot-label">Candidate-permitted offer fields</p>
            <dl className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {result.receipt.allowedFields.map((field) => (
                <div
                  key={field}
                  className="rounded-xl border border-line bg-paper/70 px-3.5 py-2.5 text-[13px]"
                >
                  <dt className="text-[11.5px] text-muted">
                    {SHAREABLE_FIELD_LABELS[field]}
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {field === "joining_date" && result.receipt.fields[field]
                      ? formatDate(result.receipt.fields[field]!)
                      : (result.receipt.fields[field] ?? "—")}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="space-y-1.5 rounded-xl bg-paper p-3.5 text-[11.5px] text-muted">
            <p>
              <span className="font-medium text-ink">
                Official version issued:
              </span>{" "}
              {formatDateTime(result.receipt.issuedAt)}
            </p>
            <p className="ot-mono break-all">
              <span className="font-sans font-medium text-ink">
                Version content SHA-256:
              </span>{" "}
              {result.receipt.contentHash}
            </p>
            <p className="pt-1">
              Unselected fields and the original PDF file are excluded from this
              cryptographic receipt.
            </p>
          </div>
        </div>
      ) : null}

      <div className="text-sm text-muted">
        <Link href="/demo" className="ot-link">
          ← Back to the interactive demo
        </Link>
      </div>
    </div>
  );
}
