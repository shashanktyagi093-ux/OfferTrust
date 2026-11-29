import type { ExtractedOfferData } from "./extractor";
import { formatPaise } from "./money";
import type { OfferDetail, OfferVersionView } from "./offers";
import type { DiscrepancyItem } from "./verification";

export interface RiskSignal {
  id: string;
  label: string;
  severity: "ok" | "warn" | "high";
  detail: string;
}

export type IntegrityVerdict =
  | "MATCHES_CURRENT"
  | "MATCHES_HISTORICAL"
  | "DISCREPANCIES_FOUND"
  | "ISSUER_CONFIRMATION_REQUIRED"
  | "NEEDS_MANUAL_REVIEW";

export interface IntegrityAssessment {
  verdict: IntegrityVerdict;
  verdictTitle: string;
  mismatchCount: number;
  missingFieldsCount: number;
  matchedVersionNo: number | null;
  currentVersionNo: number | null;
  engine: string;
  durationMs: number | null;
  warnings: string[];
  summary: string;
  signals: RiskSignal[];
  comparisonRows: Array<{
    field: string;
    officialValue: string;
    claimedValue: string;
    match: boolean | "unknown";
    page: number | null;
    excerpt: string | null;
  }>;
}

export function analyzeSubmissionIntegrity(input: {
  extracted: ExtractedOfferData | null;
  offer: OfferDetail | null;
  discrepancies: DiscrepancyItem[];
  matchedVersion: OfferVersionView | null;
  isHistoricalMatch: boolean;
  isDuplicate: boolean;
}): IntegrityAssessment {
  const {
    extracted,
    offer,
    discrepancies,
    matchedVersion,
    isHistoricalMatch,
    isDuplicate,
  } = input;
  const signals: RiskSignal[] = [];

  const currentVersion = offer
    ? (offer.versions.find((v) => v.id === offer.current_version_id) ??
      offer.versions.at(-1) ??
      null)
    : null;
  const referenceVersion = matchedVersion ?? currentVersion;

  const missingFieldNames: string[] = [];
  if (!extracted || extracted.reference === null) missingFieldNames.push("Offer reference");
  if (!extracted || extracted.candidate === null) missingFieldNames.push("Candidate name");
  if (!extracted || extracted.fixedPayPaise === null) missingFieldNames.push("Fixed pay");
  if (!extracted || extracted.ctcTotalPaise === null) missingFieldNames.push("Total CTC");
  if (!extracted || extracted.joiningDate === null) missingFieldNames.push("Joining date");

  // 1. Extraction completeness check
  if (!extracted || extracted.status !== "EXTRACTED") {
    signals.push({
      id: "extraction",
      label: "Document text extraction",
      severity: "warn",
      detail:
        extracted?.warnings?.[0] ??
        "PDF text could not be parsed cleanly (missing annexure or scanned image). Routed to manual review.",
    });
  } else if (missingFieldNames.length > 0) {
    signals.push({
      id: "extraction",
      label: `${missingFieldNames.length} missing field(s)`,
      severity: "warn",
      detail: `Missing or unknown in PDF: ${missingFieldNames.join(", ")}. Confirm against an annexure or original record.`,
    });
  } else {
    signals.push({
      id: "extraction",
      label: "Structured clause extraction",
      severity: "ok",
      detail: `Extracted ${extracted.evidence.length} source-backed clauses across ${extracted.pageCount} page(s) via ${extracted.provider}.`,
    });
  }

  // 2. Duplicate SHA-256 fingerprint check
  if (isDuplicate) {
    signals.push({
      id: "duplicate",
      label: "Duplicate file fingerprint",
      severity: "warn",
      detail:
        "Identical SHA-256 PDF hash detected against an earlier candidate submission.",
    });
  } else {
    signals.push({
      id: "duplicate",
      label: "Unique file fingerprint",
      severity: "ok",
      detail: "No duplicate SHA-256 upload found for this candidate.",
    });
  }

  // 3. Internal CTC math consistency check inside the PDF
  if (
    extracted &&
    extracted.fixedPayPaise !== null &&
    extracted.variablePayPaise !== null &&
    extracted.ctcTotalPaise !== null
  ) {
    const sum = extracted.fixedPayPaise + extracted.variablePayPaise;
    if (sum !== extracted.ctcTotalPaise) {
      signals.push({
        id: "ctc-math",
        label: "Internal CTC math mismatch",
        severity: "high",
        detail: `Fixed (${formatPaise(extracted.fixedPayPaise)}) + Variable (${formatPaise(extracted.variablePayPaise)}) = ${formatPaise(sum)}, which does not equal Total CTC (${formatPaise(extracted.ctcTotalPaise)}).`,
      });
    } else {
      signals.push({
        id: "ctc-math",
        label: "Internal CTC math consistent",
        severity: "ok",
        detail: `Fixed + Variable sums cleanly to Total CTC (${formatPaise(extracted.ctcTotalPaise)}).`,
      });
    }
  }

  // 4. Official issuer record comparison
  if (!offer || !referenceVersion) {
    signals.push({
      id: "issuer-match",
      label: "Issuer confirmation required",
      severity: "warn",
      detail:
        "No official issuer offer record is linked yet. Extracted terms alone cannot confirm authenticity.",
    });
  } else if (discrepancies.length > 0) {
    const hasPayMismatch = discrepancies.some(
      (d) =>
        d.field === "Fixed pay" ||
        d.field === "Variable pay" ||
        d.field === "Total CTC",
    );
    signals.push({
      id: "issuer-match",
      label: hasPayMismatch
        ? "Compensation mismatch vs official record"
        : "Term mismatch vs official record",
      severity: "high",
      detail: `${discrepancies.length} mismatch(es) against ${offer.reference} v${referenceVersion.version_no}: ${discrepancies.map((d) => d.field).join(", ")}.`,
    });
  } else if (isHistoricalMatch && currentVersion) {
    signals.push({
      id: "issuer-match",
      label: `Matches v${referenceVersion.version_no} · Superseded`,
      severity: "ok",
      detail: `Terms match official historical version v${referenceVersion.version_no}. Note that ${offer.reference} has since been revised to v${currentVersion.version_no}.`,
    });
  } else {
    signals.push({
      id: "issuer-match",
      label: `Matches v${referenceVersion.version_no} (Current)`,
      severity: "ok",
      detail: `Extracted terms align with ${offer.reference} v${referenceVersion.version_no} published by ${offer.org_name}.`,
    });
  }

  const mismatchCount = discrepancies.length;
  const missingFieldsCount = missingFieldNames.length;

  let verdict: IntegrityVerdict;
  let verdictTitle: string;
  let summary: string;

  if (!offer || !referenceVersion) {
    verdict = "ISSUER_CONFIRMATION_REQUIRED";
    verdictTitle = `Issuer confirmation required · ${missingFieldsCount} missing field${missingFieldsCount === 1 ? "" : "s"}`;
    summary =
      "No official offer record is linked to this submission yet. Do not treat extracted values as verified until an authorized issuer confirms them.";
  } else if (mismatchCount > 0) {
    verdict = "DISCREPANCIES_FOUND";
    verdictTitle = `${mismatchCount} mismatch${mismatchCount === 1 ? "" : "es"} · ${missingFieldsCount} missing · ${missingFieldsCount > 0 ? "manual review required" : "issuer review needed"}`;
    summary = `Detected ${mismatchCount} discrepancy against ${offer.reference} v${referenceVersion.version_no}${missingFieldsCount > 0 ? ` (${missingFieldsCount} field(s) missing — manual review required)` : ""}. Inspect the source excerpts below before recording a decision.`;
  } else if (
    !extracted ||
    extracted.status !== "EXTRACTED" ||
    extracted.fixedPayPaise === null ||
    extracted.ctcTotalPaise === null
  ) {
    verdict = "NEEDS_MANUAL_REVIEW";
    verdictTitle = `${missingFieldsCount} missing field${missingFieldsCount === 1 ? "" : "s"} · manual review required`;
    summary =
      "Compensation terms are incomplete or unreadable (e.g., missing salary annexure or scanned PDF). Confirm manually before verifying.";
  } else if (isHistoricalMatch && currentVersion) {
    verdict = "MATCHES_HISTORICAL";
    verdictTitle = `Matches v${referenceVersion.version_no} · Superseded by v${currentVersion.version_no}`;
    summary = `Genuine earlier letter matching ${offer.reference} v${referenceVersion.version_no}. A newer revision (v${currentVersion.version_no}) is now current.`;
  } else {
    verdict = "MATCHES_CURRENT";
    verdictTitle = `Matches v${referenceVersion.version_no} · 0 mismatches`;
    summary = `All extracted terms match ${offer.reference} v${referenceVersion.version_no} (${offer.org_name}).`;
  }

  const ev = (field: string) =>
    extracted?.evidence.find((e) => e.field === field) ?? null;

  const comparisonRows: IntegrityAssessment["comparisonRows"] = [
    {
      field: "Offer reference",
      officialValue: offer?.reference ?? "Not linked",
      claimedValue: extracted?.reference ?? "Unknown",
      match:
        offer && extracted?.reference
          ? offer.reference.toUpperCase() === extracted.reference.toUpperCase()
          : "unknown",
      page: ev("reference")?.page ?? null,
      excerpt: ev("reference")?.excerpt ?? null,
    },
    {
      field: "Candidate name",
      officialValue: offer?.candidate_name ?? "Not linked",
      claimedValue: extracted?.candidate ?? "Unknown",
      match:
        offer && extracted?.candidate
          ? offer.candidate_name.trim().toLowerCase() ===
            extracted.candidate.trim().toLowerCase()
          : "unknown",
      page: ev("candidate")?.page ?? null,
      excerpt: ev("candidate")?.excerpt ?? null,
    },
    {
      field: "Fixed pay",
      officialValue: referenceVersion
        ? formatPaise(referenceVersion.fixed_pay_paise)
        : "Not linked",
      claimedValue:
        extracted?.fixedPayPaise !== null &&
        extracted?.fixedPayPaise !== undefined
          ? formatPaise(extracted.fixedPayPaise)
          : (extracted?.fixedPayRaw ?? "Unknown"),
      match:
        referenceVersion &&
        extracted?.fixedPayPaise !== null &&
        extracted?.fixedPayPaise !== undefined
          ? referenceVersion.fixed_pay_paise === extracted.fixedPayPaise
          : "unknown",
      page: ev("fixedPay")?.page ?? null,
      excerpt: ev("fixedPay")?.excerpt ?? null,
    },
    {
      field: "Variable pay",
      officialValue: referenceVersion
        ? formatPaise(referenceVersion.variable_pay_paise)
        : "Not linked",
      claimedValue:
        extracted?.variablePayPaise !== null &&
        extracted?.variablePayPaise !== undefined
          ? formatPaise(extracted.variablePayPaise)
          : (extracted?.variablePayRaw ?? "Unknown"),
      match:
        referenceVersion &&
        extracted?.variablePayPaise !== null &&
        extracted?.variablePayPaise !== undefined
          ? referenceVersion.variable_pay_paise === extracted.variablePayPaise
          : "unknown",
      page: ev("variablePay")?.page ?? null,
      excerpt: ev("variablePay")?.excerpt ?? null,
    },
    {
      field: "Total CTC",
      officialValue: referenceVersion
        ? formatPaise(referenceVersion.ctc_total_paise)
        : "Not linked",
      claimedValue:
        extracted?.ctcTotalPaise !== null &&
        extracted?.ctcTotalPaise !== undefined
          ? formatPaise(extracted.ctcTotalPaise)
          : (extracted?.ctcTotalRaw ?? "Unknown"),
      match:
        referenceVersion &&
        extracted?.ctcTotalPaise !== null &&
        extracted?.ctcTotalPaise !== undefined
          ? referenceVersion.ctc_total_paise === extracted.ctcTotalPaise
          : "unknown",
      page: ev("ctcTotal")?.page ?? null,
      excerpt: ev("ctcTotal")?.excerpt ?? null,
    },
    {
      field: "Joining date",
      officialValue: referenceVersion?.joining_date ?? "Not linked",
      claimedValue:
        extracted?.joiningDate ?? extracted?.joiningDateRaw ?? "Unknown",
      match:
        referenceVersion && extracted?.joiningDate
          ? referenceVersion.joining_date === extracted.joiningDate
          : "unknown",
      page: ev("joiningDate")?.page ?? null,
      excerpt: ev("joiningDate")?.excerpt ?? null,
    },
  ];

  return {
    verdict,
    verdictTitle,
    mismatchCount,
    missingFieldsCount,
    matchedVersionNo: referenceVersion?.version_no ?? null,
    currentVersionNo: currentVersion?.version_no ?? null,
    engine: extracted?.provider ?? "local-pdf-parser",
    durationMs: extracted?.durationMs ?? null,
    warnings: extracted?.warnings ?? [],
    summary,
    signals,
    comparisonRows,
  };
}
