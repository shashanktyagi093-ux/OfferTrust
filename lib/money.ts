/**
 * Money is stored as integer paise, never as a float. One rupee = 100 paise.
 * The currency and pay period are stored next to the amount so a number is
 * never ambiguous.
 */

export const PAISE_PER_RUPEE = 100;

/** Accepts "10,00,000", "1000000", "1000000.50", or a number. */
export function parseRupeesToPaise(input: string | number): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) return null;
    return Math.round(input * PAISE_PER_RUPEE);
  }

  const cleaned = input.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const [whole, fraction = ""] = cleaned.split(".");
  const paise = Number(whole) * PAISE_PER_RUPEE + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? paise : null;
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrCompactFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** 120000000 paise -> "₹12,00,000" */
export function formatPaise(paise: number): string {
  return inrFormatter.format(paise / PAISE_PER_RUPEE);
}

/** 120000000 paise -> "₹12L" */
export function formatPaiseCompact(paise: number): string {
  return inrCompactFormatter.format(paise / PAISE_PER_RUPEE);
}

export function formatRupeesPlain(paise: number): string {
  return (paise / PAISE_PER_RUPEE).toLocaleString("en-IN");
}
