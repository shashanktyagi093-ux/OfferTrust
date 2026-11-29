import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 border-b border-line pb-7 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? <p className="ot-label mb-2.5">{eyebrow}</p> : null}
        <h1 className="font-serif text-3xl leading-[1.1] font-semibold tracking-tight sm:text-[38px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="ot-card px-4 py-3.5">
      <p className="ot-label">{label}</p>
      <p className="mt-1.5 font-serif text-2xl leading-none font-semibold">
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[11.5px] text-muted">{hint}</p> : null}
    </div>
  );
}

export function SectionTitle({
  title,
  hint,
  id,
}: {
  title: string;
  hint?: string;
  id?: string;
}) {
  return (
    <div id={id} className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="text-[13px] font-semibold tracking-tight">{title}</h2>
      {hint ? <p className="text-[11.5px] text-muted">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  note,
}: {
  title: string;
  body: string;
  note?: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-paper/60 px-5 py-8 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
        {body}
      </p>
      {note ? (
        <p className="mt-3 text-[11px] tracking-wide text-muted uppercase">
          {note}
        </p>
      ) : null}
    </div>
  );
}

export function KeyValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2 last:border-b-0">
      <span className="text-[12px] text-muted">{label}</span>
      <span className="text-right text-[13px] font-medium">{value}</span>
    </div>
  );
}

/** Semantic status or alert banner shared across workspaces. */
export function StatusBanner({
  tone = "ok",
  children,
}: {
  tone?: "ok" | "warn";
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "warn" ? "alert" : "status"}
      className={
        tone === "warn"
          ? "ot-card border-warn/30 bg-warn-soft/75 px-4 py-3 text-[13px] leading-relaxed text-warn"
          : "ot-card border-verify/30 bg-verify-soft/65 px-4 py-3 text-[13px] leading-relaxed text-verify"
      }
    >
      {children}
    </div>
  );
}
