import type { IntegrityAssessment } from "./ai-inspector";
import type { DiscrepancyItem } from "./verification";

export interface DiscrepancyExplanation {
  provider: string;
  explanation: string;
  nextStep: string;
  passages: Array<{ field: string; page: number | null; excerpt: string }>;
  usedFallback: boolean;
}

function buildDeterministicExplanation(input: {
  reference: string | null;
  discrepancies: DiscrepancyItem[];
  assessment: IntegrityAssessment;
  isDuplicate: boolean;
}): DiscrepancyExplanation {
  const { reference, discrepancies, assessment, isDuplicate } = input;
  const passages = discrepancies
    .filter((d) => d.excerpt)
    .map((d) => ({
      field: d.field,
      page: d.page,
      excerpt: d.excerpt!,
    }));

  if (discrepancies.length > 0) {
    const parts = discrepancies.map(
      (d) =>
        `${d.field} is ${d.claimedValue} in the uploaded PDF vs ${d.officialValue} in the official ${reference ?? "offer"} record`,
    );
    const hasFixed = discrepancies.some((d) => d.field === "Fixed pay");
    const hasVar = discrepancies.some((d) => d.field === "Variable pay");
    const explanation =
      hasFixed && hasVar
        ? `The uploaded letter changes the guaranteed vs performance-linked compensation split (${parts.join("; ")}). Ask the issuer to confirm the fixed and variable split before accepting.`
        : `Found ${discrepancies.length} discrepancy against the issuer's record: ${parts.join("; ")}.`;

    return {
      provider: "local-evidence-summary",
      explanation,
      nextStep:
        "Check the source passages below and record Reject (with reason) or request a corrected copy.",
      passages,
      usedFallback: Boolean(process.env.GEMINI_API_KEY?.trim()),
    };
  }

  if (assessment.verdict === "MATCHES_HISTORICAL") {
    return {
      provider: "local-evidence-summary",
      explanation: `This copy matches official historical version v${assessment.matchedVersionNo}, which has since been superseded by v${assessment.currentVersionNo}.`,
      nextStep:
        "You can verify this as an authentic earlier version or ask the candidate to use the latest revision.",
      passages,
      usedFallback: false,
    };
  }

  if (isDuplicate) {
    return {
      provider: "local-evidence-summary",
      explanation:
        "This PDF has the exact same SHA-256 file hash as an earlier upload from the same candidate.",
      nextStep: "Confirm whether the earlier submission already covers this letter.",
      passages,
      usedFallback: false,
    };
  }

  return {
    provider: "local-evidence-summary",
    explanation: assessment.summary,
    nextStep:
      assessment.missingFieldsCount > 0
        ? "Ask the candidate to upload the missing salary annexure or verify manually against your HR system."
        : "Record a verification decision with a written reason.",
    passages,
    usedFallback: false,
  };
}

export async function explainSubmissionDiscrepancy(input: {
  reference: string | null;
  orgName: string;
  discrepancies: DiscrepancyItem[];
  assessment: IntegrityAssessment;
  isDuplicate: boolean;
}): Promise<DiscrepancyExplanation> {
  const fallback = buildDeterministicExplanation(input);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || input.discrepancies.length === 0) {
    return fallback;
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  if (!/^gemini-[a-z0-9.-]+$/.test(model)) {
    return fallback;
  }

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
          "Api-Revision": "2026-05-20",
        },
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          model,
          store: false,
          system_instruction:
            "You explain verified offer-letter discrepancies in 1-2 plain sentences strictly from the provided JSON facts. Never invent numbers, and always tell the HR reviewer what to verify next.",
          input: [
            {
              type: "text",
              text: JSON.stringify({
                organization: input.orgName,
                reference: input.reference,
                discrepancies: input.discrepancies,
                isDuplicate: input.isDuplicate,
              }),
            },
          ],
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                explanation: { type: "string" },
                nextStep: { type: "string" },
              },
              required: ["explanation", "nextStep"],
              additionalProperties: false,
            },
          },
        }),
      },
    );

    if (!res.ok) return fallback;
    const body = (await res.json()) as {
      status?: string;
      steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    };
    const output = body.steps?.filter((s) => s.type === "model_output").at(-1);
    const raw = output?.content
      ?.filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text)
      .join("");
    if (!raw) return fallback;

    const parsed = JSON.parse(raw) as {
      explanation?: string;
      nextStep?: string;
    };
    if (!parsed.explanation || !parsed.nextStep) return fallback;

    return {
      provider: `gemini/${model}`,
      explanation: parsed.explanation.trim(),
      nextStep: parsed.nextStep.trim(),
      passages: fallback.passages,
      usedFallback: false,
    };
  } catch {
    return fallback;
  }
}
