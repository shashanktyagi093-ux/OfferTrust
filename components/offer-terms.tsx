import { KeyValue } from "@/components/ui";
import { formatPaise } from "@/lib/money";
import { formatDate } from "@/lib/time";
import type { OfferVersionView } from "@/lib/offers";

export function OfferTerms({ version }: { version: OfferVersionView }) {
  const extras: Array<[string, number]> = [
    ["Joining bonus", version.joining_bonus_paise],
    ["Equity", version.equity_value_paise],
  ].filter(([, value]) => (value as number) > 0) as Array<[string, number]>;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="ot-card p-4">
        <p className="ot-label">Compensation</p>
        <p className="mt-2 font-serif text-[26px] leading-none font-semibold">
          {formatPaise(version.ctc_total_paise)}
        </p>
        <p className="mt-1 text-[11.5px] text-muted">
          total CTC · {version.currency} · {version.pay_period.toLowerCase()}
        </p>

        <dl className="mt-3">
          <KeyValue label="Fixed pay" value={formatPaise(version.fixed_pay_paise)} />
          <KeyValue
            label="Variable pay (up to)"
            value={formatPaise(version.variable_pay_paise)}
          />
          {extras.map(([label, value]) => (
            <KeyValue key={label} label={label} value={formatPaise(value)} />
          ))}
        </dl>
      </div>

      <div className="ot-card p-4">
        <p className="ot-label">Terms</p>
        <dl className="mt-2">
          <KeyValue label="Role" value={version.role_title} />
          <KeyValue label="Level" value={version.level ?? "Not stated"} />
          <KeyValue label="Location" value={version.location ?? "Not stated"} />
          <KeyValue label="Employment" value={version.employment_type} />
          <KeyValue label="Joining date" value={formatDate(version.joining_date)} />
          <KeyValue label="Version" value={`v${version.version_no}`} />
        </dl>
      </div>
    </div>
  );
}
