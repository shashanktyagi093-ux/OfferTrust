import { formatPaise } from "@/lib/money";
import type { OfferVersionView } from "@/lib/offers";
import { formatDate, formatDateTime } from "@/lib/time";

function diffVersions(
  prev: OfferVersionView,
  next: OfferVersionView,
): Array<{ label: string; from: string; to: string }> {
  const changes: Array<{ label: string; from: string; to: string }> = [];
  if (prev.role_title !== next.role_title) {
    changes.push({ label: "Role", from: prev.role_title, to: next.role_title });
  }
  if ((prev.location ?? "") !== (next.location ?? "")) {
    changes.push({
      label: "Location",
      from: prev.location ?? "Not set",
      to: next.location ?? "Not set",
    });
  }
  if (prev.fixed_pay_paise !== next.fixed_pay_paise) {
    changes.push({
      label: "Fixed pay",
      from: formatPaise(prev.fixed_pay_paise),
      to: formatPaise(next.fixed_pay_paise),
    });
  }
  if (prev.variable_pay_paise !== next.variable_pay_paise) {
    changes.push({
      label: "Variable pay",
      from: formatPaise(prev.variable_pay_paise),
      to: formatPaise(next.variable_pay_paise),
    });
  }
  if (prev.ctc_total_paise !== next.ctc_total_paise) {
    changes.push({
      label: "Total CTC",
      from: formatPaise(prev.ctc_total_paise),
      to: formatPaise(next.ctc_total_paise),
    });
  }
  if (prev.joining_date !== next.joining_date) {
    changes.push({
      label: "Joining date",
      from: formatDate(prev.joining_date),
      to: formatDate(next.joining_date),
    });
  }
  return changes;
}

export function RevisionTimeline({
  versions,
  currentVersionId,
  acceptedVersionId,
  showHashes = false,
}: {
  versions: OfferVersionView[];
  currentVersionId: string | null;
  acceptedVersionId?: string | null;
  showHashes?: boolean;
}) {
  const ordered = [...versions];
  const reversed = [...versions].reverse();

  return (
    <ol className="space-y-3">
      {reversed.map((version) => {
        const idx = ordered.findIndex((v) => v.id === version.id);
        const prev = idx > 0 ? ordered[idx - 1] : null;
        const changes = prev ? diffVersions(prev, version) : [];

        return (
          <li key={version.id} className="ot-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="ot-mono text-[11px] text-muted">
                  v{version.version_no}
                  {version.id === currentVersionId ? " · current" : " · historical"}
                  {acceptedVersionId === version.id ? " · accepted by candidate" : ""}
                </p>
                <p className="mt-1 text-[13.5px] font-medium">
                  {version.role_title} · {formatPaise(version.ctc_total_paise)}
                </p>
                <p className="text-[11.5px] text-muted">
                  Published by {version.issued_by_name} ·{" "}
                  {formatDateTime(version.issued_at)} · Joining{" "}
                  {formatDate(version.joining_date)}
                </p>
              </div>
              <span
                className={
                  version.id === currentVersionId ? "ot-pill-ok" : "ot-pill-neutral"
                }
              >
                {version.id === currentVersionId ? "Current" : "Superseded"}
              </span>
            </div>

            {prev ? (
              <div className="mt-3 rounded-xl border border-line bg-paper/70 p-3 text-[13px]">
                <p className="ot-label text-[10.5px]">
                  {`Changed from v${prev.version_no}`}
                </p>
                {changes.length === 0 ? (
                  <p className="mt-1 text-muted">
                    No term values changed from v{prev.version_no}.
                  </p>
                ) : (
                  <>
                    <p className="mt-1 text-ink">
                      {changes
                        .map((c) => `${c.label} changed from ${c.from} to ${c.to}`)
                        .join(". ")}
                      . Published by {version.issued_by_name}.
                    </p>
                    <ul className="mt-2 space-y-1 text-[12.5px]">
                      {changes.map((c) => (
                        <li key={c.label} className="flex flex-wrap gap-1.5">
                          <span className="font-medium text-ink">{c.label}:</span>
                          <span className="text-muted line-through">{c.from}</span>
                          <span aria-hidden>→</span>
                          <span className="font-medium text-verify">{c.to}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            ) : null}

            {showHashes ? (
              <p className="ot-mono mt-2 border-t border-line pt-2 text-[10px] break-all text-muted">
                {version.content_hash}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
