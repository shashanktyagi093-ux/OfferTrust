import type { ActiveBlacklistRow } from "@/lib/fraud";
import { formatDateTime } from "@/lib/time";

export function BlacklistBanner({
  entries,
}: {
  entries: ActiveBlacklistRow[];
}) {
  if (entries.length === 0) return null;

  return (
    <div className="space-y-3" role="alert">
      {entries.map((entry) => (
        <section
          key={entry.id}
          className="ot-card border-warn/40 bg-warn-soft/80 p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="ot-pill-warn">Active blacklist enforcement</span>
              <h2 className="mt-2 font-serif text-[19px] font-semibold text-warn">
                Restricted standing: {entry.subject_label}
              </h2>
            </div>
            <span className="text-[11px] font-mono text-warn/80">
              Recorded {formatDateTime(entry.created_at)}
            </span>
          </div>

          <p className="text-[13px] leading-relaxed text-ink">
            <span className="font-medium">Admin finding:</span> {entry.reason}
          </p>

          {entry.subject_type === "ORGANIZATION" ? (
            <p className="text-[12px] text-warn">
              Official offer issuance and revisions are blocked while this
              blacklist entry remains active.
            </p>
          ) : null}

          {entry.report_id && entry.report_status === "CONFIRMED_BLACKLISTED" ? (
            <form
              action={`/api/reports/${entry.report_id}/appeal`}
              method="post"
              className="flex flex-col gap-2 border-t border-warn/20 pt-3 sm:flex-row sm:items-center"
            >
              <input
                type="text"
                name="appeal_text"
                required
                minLength={10}
                maxLength={2000}
                placeholder="Submit formal appeal / remediation explanation (min 10 chars)..."
                aria-label="Blacklist appeal explanation"
                className="ot-input flex-1 bg-white"
              />
              <button type="submit" className="ot-btn-secondary shrink-0">
                Submit appeal
              </button>
            </form>
          ) : null}

          {entry.report_status === "APPEALED" ? (
            <p className="border-t border-warn/20 pt-2.5 text-[12px] text-muted">
              <span className="font-medium text-ink">Appeal under review:</span>{" "}
              {entry.appeal_text}
            </p>
          ) : null}

          {entry.report_status === "APPEAL_RESOLVED" &&
          entry.appeal_resolution_reason ? (
            <p className="border-t border-warn/20 pt-2.5 text-[12px] text-muted">
              <span className="font-medium text-ink">Admin appeal ruling:</span>{" "}
              {entry.appeal_resolution_reason}
            </p>
          ) : null}
        </section>
      ))}
    </div>
  );
}
