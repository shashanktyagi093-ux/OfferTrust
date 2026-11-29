import { parseRupeesToPaise } from "./money";
import type { IssueOfferDraft } from "./offers";

export type ParsedOfferForm =
  | { ok: true; draft: IssueOfferDraft }
  | { ok: false; code: string; message: string };

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}

function optionalText(form: FormData, key: string): string | null {
  const value = text(form, key);
  return value.length > 0 ? value : null;
}

/**
 * Server-side parsing for the issuance form. The same rules apply whether the
 * request comes from the UI or from a script.
 */
export function parseOfferForm(form: FormData, orgId: string): ParsedOfferForm {
  const reference = text(form, "reference").toUpperCase();
  if (!reference) {
    return { ok: false, code: "INVALID_REFERENCE", message: "An offer reference is required." };
  }

  const candidateEmail = text(form, "candidateEmail").toLowerCase();
  if (!candidateEmail.includes("@")) {
    return { ok: false, code: "CANDIDATE_NOT_FOUND", message: "Enter the candidate's account email." };
  }

  const roleTitle = text(form, "roleTitle");
  if (roleTitle.length < 2) {
    return { ok: false, code: "INVALID_ROLE", message: "A role title is required." };
  }

  const joiningDate = text(form, "joiningDate");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) {
    return { ok: false, code: "INVALID_DATE", message: "Joining date must be YYYY-MM-DD." };
  }

  const fixed = parseRupeesToPaise(text(form, "fixedPay") || "0");
  const variable = parseRupeesToPaise(text(form, "variablePay") || "0");
  const bonus = parseRupeesToPaise(text(form, "joiningBonus") || "0");
  const equity = parseRupeesToPaise(text(form, "equityValue") || "0");

  if (fixed === null || variable === null || bonus === null || equity === null) {
    return {
      ok: false,
      code: "INVALID_AMOUNT",
      message: "Pay components must be positive rupee amounts.",
    };
  }

  const currency = (text(form, "currency") || "INR").toUpperCase();
  if (currency !== "INR") {
    return {
      ok: false,
      code: "INVALID_CURRENCY",
      message: "This demo supports INR offers only.",
    };
  }

  const payPeriod = (text(form, "payPeriod") || "ANNUAL").toUpperCase();

  return {
    ok: true,
    draft: {
      orgId,
      reference,
      candidateEmail,
      roleTitle,
      level: optionalText(form, "level"),
      location: optionalText(form, "location"),
      employmentType: text(form, "employmentType") || "Full-time, permanent",
      currency,
      payPeriod,
      fixedPayPaise: fixed,
      variablePayPaise: variable,
      joiningBonusPaise: bonus,
      equityValuePaise: equity,
      joiningDate,
      documentId: optionalText(form, "documentId"),
    },
  };
}
