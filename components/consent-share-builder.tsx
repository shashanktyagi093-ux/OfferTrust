"use client";

import { useState } from "react";

import {
  SHAREABLE_FIELDS,
  SHAREABLE_FIELD_LABELS,
  type ShareableField,
} from "@/lib/types";

export interface SharePreviewValues {
  existence_only: string;
  company: string;
  role_title: string;
  ctc_total: string;
  fixed_pay: string;
  variable_pay: string;
  joining_date: string;
  status: string;
}

export function ConsentShareBuilder({
  offerId,
  versions,
  defaultVersionId,
  organizations,
  pendingRequests,
  previewValuesByVersion,
}: {
  offerId: string;
  versions: Array<{ id: string; version_no: number }>;
  defaultVersionId: string;
  organizations: Array<{ id: string; name: string }>;
  pendingRequests: Array<{
    id: string;
    requester_org_id: string;
    requester_org_name: string;
    purpose: string;
  }>;
  previewValuesByVersion: Record<string, SharePreviewValues>;
}) {
  const [selectedOrgId, setSelectedOrgId] = useState(
    pendingRequests[0]?.requester_org_id ?? organizations[0]?.id ?? "",
  );
  const [selectedRequestId, setSelectedRequestId] = useState(
    pendingRequests[0]?.id ?? "",
  );
  const [selectedVersionId, setSelectedVersionId] = useState(defaultVersionId);
  const [selectedFields, setSelectedFields] = useState<ShareableField[]>([
    "company",
    "role_title",
    "ctc_total",
  ]);
  const [expiresInDays, setExpiresInDays] = useState("7");

  const toggleField = (field: ShareableField) => {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field],
    );
  };

  const preview =
    previewValuesByVersion[selectedVersionId] ??
    Object.values(previewValuesByVersion)[0];
  const recipientName =
    organizations.find((o) => o.id === selectedOrgId)?.name ?? "Recipient HR";
  const selectedVersionNo =
    versions.find((v) => v.id === selectedVersionId)?.version_no ?? 1;

  return (
    <form action="/api/app/consent" method="post" className="ot-card space-y-5 p-5">
      <input type="hidden" name="offer_id" value={offerId} />
      <input type="hidden" name="request_id" value={selectedRequestId} />

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="recipient_org_id"
            className="block text-[12px] font-medium"
          >
            Recipient company
          </label>
          <select
            id="recipient_org_id"
            name="recipient_org_id"
            value={selectedOrgId}
            onChange={(e) => {
              setSelectedOrgId(e.target.value);
              const match = pendingRequests.find(
                (r) => r.requester_org_id === e.target.value,
              );
              setSelectedRequestId(match?.id ?? "");
            }}
            className="ot-input mt-1.5"
          >
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="version_id" className="block text-[12px] font-medium">
            Verified version
          </label>
          <select
            id="version_id"
            name="version_id"
            value={selectedVersionId}
            onChange={(e) => setSelectedVersionId(e.target.value)}
            className="ot-input mt-1.5"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.version_no}
                {v.id === defaultVersionId ? " (current)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="expires_in_days"
            className="block text-[12px] font-medium"
          >
            Access duration
          </label>
          <select
            id="expires_in_days"
            name="expires_in_days"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(e.target.value)}
            className="ot-input mt-1.5"
          >
            <option value="1">1 day</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="30">30 days</option>
          </select>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <fieldset>
          <legend className="text-[12px] font-medium">Fields to share</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {SHAREABLE_FIELDS.map((field) => {
              const checked = selectedFields.includes(field);
              return (
                <label
                  key={field}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px] transition-colors ${
                    checked
                      ? "border-ink bg-paper font-medium"
                      : "border-line bg-surface text-muted"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="fields"
                    value={field}
                    checked={checked}
                    onChange={() => toggleField(field)}
                    className="size-3.5 accent-ink"
                  />
                  {SHAREABLE_FIELD_LABELS[field]}
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Live exact recipient preview */}
        <div className="rounded-2xl border border-line-strong bg-paper/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="ot-label">Exact recipient preview</p>
            <span className="ot-mono text-[10.5px] text-muted">
              {recipientName} · v{selectedVersionNo}
            </span>
          </div>

          {selectedFields.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-warn">
              Select at least one field to preview and share.
            </p>
          ) : (
            <dl className="mt-3 space-y-0">
              {SHAREABLE_FIELDS.filter((f) => selectedFields.includes(f)).map(
                (field) => (
                  <div
                    key={field}
                    className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 text-[12px] last:border-b-0"
                  >
                    <dt className="text-muted">{SHAREABLE_FIELD_LABELS[field]}</dt>
                    <dd className="text-right font-medium text-ink">
                      {preview?.[field] ?? "—"}
                    </dd>
                  </div>
                ),
              )}
            </dl>
          )}

          <p className="mt-3 text-[11px] text-muted">
            Your name, email, offer reference and version identify this shared
            record. Only the selected terms are included. Access is granted to
            this company&apos;s hiring team until the chosen expiry. Revoke future
            access at any time.
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={selectedFields.length === 0}
          className="ot-btn-primary disabled:opacity-50"
        >
          Grant selective access
        </button>
      </div>
    </form>
  );
}
