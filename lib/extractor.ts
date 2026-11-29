import { inflateSync } from "node:zlib";
import { PDFArray, PDFDocument, PDFName, PDFRawStream, PDFRef } from "pdf-lib";

import { parseRupeesToPaise } from "./money";
import { extractWithGemini } from "./gemini-extractor";

export interface ExtractedEvidence {
  field: string;
  page: number;
  excerpt: string;
  verification?: "text-matched" | "visual-review";
}

export interface ExtractedOfferData {
  status: "EXTRACTED" | "FAILED" | "MANUAL_REVIEW";
  provider: string;
  reference: string | null;
  company: string | null;
  candidate: string | null;
  roleTitle: string | null;
  currency: string | null;
  payPeriod: string | null;
  fixedPayPaise: number | null;
  fixedPayRaw: string | null;
  variablePayPaise: number | null;
  variablePayRaw: string | null;
  ctcTotalPaise: number | null;
  ctcTotalRaw: string | null;
  joiningDate: string | null;
  joiningDateRaw: string | null;
  evidence: ExtractedEvidence[];
  pageCount: number;
  warnings?: string[];
  durationMs?: number;
}

const MONTHS: Record<string, string> = {
  january: "01",
  jan: "01",
  february: "02",
  feb: "02",
  march: "03",
  mar: "03",
  april: "04",
  apr: "04",
  may: "05",
  june: "06",
  jun: "06",
  july: "07",
  jul: "07",
  august: "08",
  aug: "08",
  september: "09",
  sep: "09",
  sept: "09",
  october: "10",
  oct: "10",
  november: "11",
  nov: "11",
  december: "12",
  dec: "12",
};

function decodePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function decodeHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, "");
  if (clean.length % 2 !== 0) return "";
  return Buffer.from(clean, "hex").toString("latin1");
}

function extractTextTokensFromStream(content: string): string[] {
  const tokens: string[] = [];
  // Match (...) Tj, <hex> Tj, or [...] TJ
  const regex =
    /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|<([0-9A-Fa-f\s]+)>\s*Tj|\[(.*?)\]\s*TJ/gs;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    if (match[1] !== undefined) {
      const text = decodePdfLiteral(match[1]).trim();
      if (text) tokens.push(text);
    } else if (match[2] !== undefined) {
      const text = decodeHexString(match[2]).trim();
      if (text) tokens.push(text);
    } else if (match[3] !== undefined) {
      const parts: string[] = [];
      const inner = /\(([^()\\]*(?:\\.[^()\\]*)*)\)|<([0-9A-Fa-f\s]+)>/g;
      let sub: RegExpExecArray | null;
      while ((sub = inner.exec(match[3])) !== null) {
        if (sub[1] !== undefined) parts.push(decodePdfLiteral(sub[1]));
        else if (sub[2] !== undefined) parts.push(decodeHexString(sub[2]));
      }
      const joined = parts.join("").trim();
      if (joined) tokens.push(joined);
    }
  }
  return tokens;
}

function decodeStreamBytes(stream: PDFRawStream): string {
  const filter = stream.dict.get(PDFName.of("Filter"));
  const raw = Buffer.from(stream.contents);
  const isFlate =
    filter === PDFName.of("FlateDecode") ||
    (filter instanceof PDFArray &&
      filter.asArray().includes(PDFName.of("FlateDecode")));

  if (isFlate) {
    try {
      return inflateSync(raw).toString("latin1");
    } catch {
      return raw.toString("latin1");
    }
  }
  return raw.toString("latin1");
}

export function parseHumanDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  // "1 February 2027" or "15 Feb 2027"
  const dmy = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (dmy) {
    const month = MONTHS[dmy[2].toLowerCase()];
    if (month) {
      return `${dmy[3]}-${month}-${dmy[1].padStart(2, "0")}`;
    }
  }
  return null;
}

export function parseAmount(raw: string): number | null {
  const match = raw.match(/(?:INR|USD|EUR|₹|\$)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!match) return null;
  return parseRupeesToPaise(match[1]);
}

export async function extractOfferFromDocument(
  bytes: Buffer,
  mimeType = "application/pdf",
): Promise<ExtractedOfferData> {
  const started = performance.now();
  if (mimeType.startsWith("image/")) {
    if (process.env.GEMINI_API_KEY?.trim()) {
      try {
        const generated = await extractWithGemini(bytes, [""], 1, mimeType);
        return { ...generated, durationMs: Math.round(performance.now() - started) };
      } catch {
        // Fall through to manual review cleanly on image OCR failure
      }
    }
    return {
      status: "MANUAL_REVIEW",
      provider: "image-manual-review",
      reference: null,
      company: null,
      candidate: null,
      roleTitle: null,
      currency: null,
      payPeriod: null,
      fixedPayPaise: null,
      fixedPayRaw: null,
      variablePayPaise: null,
      variablePayRaw: null,
      ctcTotalPaise: null,
      ctcTotalRaw: null,
      joiningDate: null,
      joiningDateRaw: null,
      evidence: [],
      pageCount: 1,
      warnings: [
        "Image offer letter stored privately. Multimodal AI OCR is unavailable without GEMINI_API_KEY; review the image visually before confirming.",
      ],
      durationMs: Math.round(performance.now() - started),
    };
  }

  const result = await extractLocally(bytes);
  if (process.env.GEMINI_API_KEY?.trim() && result.data.status !== "FAILED") {
    try {
      const generated = await extractWithGemini(
        bytes,
        result.pages,
        result.data.pageCount,
        "application/pdf",
      );
      return { ...generated, durationMs: Math.round(performance.now() - started) };
    } catch {
      result.data.warnings = [
        "Gemini extraction was unavailable or its response failed validation. Local extraction is shown for manual review.",
      ];
      result.data.status = "MANUAL_REVIEW";
    }
  }
  return { ...result.data, durationMs: Math.round(performance.now() - started) };
}

export async function extractOfferFromPdf(
  pdfBytes: Buffer,
): Promise<ExtractedOfferData> {
  return extractOfferFromDocument(pdfBytes, "application/pdf");
}

async function extractLocally(pdfBytes: Buffer): Promise<{ data: ExtractedOfferData; pages: string[] }> {
  let extractedPages: string[] = [];
  try {
    if (pdfBytes.length > 10 * 1024 * 1024) throw new Error("PDF size limit exceeded");
    const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const pages = doc.getPages();
    if (pages.length > 40) throw new Error("PDF page limit exceeded");
    const pageTokens: Array<{ page: number; tokens: string[] }> = [];

    for (let idx = 0; idx < pages.length; idx++) {
      const rawContents = pages[idx].node.Contents();
      const contents =
        rawContents instanceof PDFRef
          ? doc.context.lookup(rawContents)
          : rawContents;
      const streams: PDFRawStream[] = [];

      if (contents instanceof PDFRawStream) {
        streams.push(contents);
      } else if (contents instanceof PDFArray) {
        for (const item of contents.asArray()) {
          const resolved =
            item instanceof PDFRef ? doc.context.lookup(item) : item;
          if (resolved instanceof PDFRawStream) streams.push(resolved);
        }
      }

      const tokens: string[] = [];
      for (const stream of streams) {
        const text = decodeStreamBytes(stream);
        tokens.push(...extractTextTokensFromStream(text));
      }
      pageTokens.push({ page: idx + 1, tokens });
    }
    extractedPages = pageTokens.map((page) => page.tokens.join("\n"));

    const totalTokens = pageTokens.reduce((acc, p) => acc + p.tokens.length, 0);
    if (totalTokens === 0) {
      return { pages: extractedPages, data: {
        status: "MANUAL_REVIEW",
        provider: "local-pdf-parser",
        reference: null,
        company: null,
        candidate: null,
        roleTitle: null,
        currency: null,
        payPeriod: null,
        fixedPayPaise: null,
        fixedPayRaw: null,
        variablePayPaise: null,
        variablePayRaw: null,
        ctcTotalPaise: null,
        ctcTotalRaw: null,
        joiningDate: null,
        joiningDateRaw: null,
        evidence: [],
        pageCount: pages.length,
      }};
    }

    let reference: string | null = null;
    let company: string | null = null;
    let candidate: string | null = null;
    let roleTitle: string | null = null;
    let currency: string | null = null;
    let payPeriod: string | null = null;
    let fixedPayPaise: number | null = null;
    let fixedPayRaw: string | null = null;
    let variablePayPaise: number | null = null;
    let variablePayRaw: string | null = null;
    let ctcTotalPaise: number | null = null;
    let ctcTotalRaw: string | null = null;
    let joiningDate: string | null = null;
    let joiningDateRaw: string | null = null;
    const evidence: ExtractedEvidence[] = [];

    const recordField = (
      label: string,
      value: string,
      page: number,
      excerpt: string,
    ) => {
      const lower = label.toLowerCase().trim();

      if (!reference && (lower === "reference" || lower === "offer id")) {
        reference = value;
        evidence.push({ field: "reference", page, excerpt });
      } else if (!candidate && lower === "candidate") {
        candidate = value;
        evidence.push({ field: "candidate", page, excerpt });
      } else if (!roleTitle && lower === "role") {
        roleTitle = value;
        evidence.push({ field: "roleTitle", page, excerpt });
      } else if (!currency && lower === "currency") {
        currency = value.toUpperCase();
        evidence.push({ field: "currency", page, excerpt });
      } else if (!payPeriod && lower === "pay period") {
        payPeriod = value.toUpperCase();
        evidence.push({ field: "payPeriod", page, excerpt });
      } else if (!fixedPayRaw && lower.startsWith("fixed pay")) {
        fixedPayRaw = value;
        fixedPayPaise = parseAmount(value);
        evidence.push({ field: "fixedPay", page, excerpt });
      } else if (!variablePayRaw && lower.startsWith("variable pay")) {
        variablePayRaw = value;
        variablePayPaise = parseAmount(value);
        evidence.push({ field: "variablePay", page, excerpt });
      } else if (!ctcTotalRaw && (lower === "total ctc" || lower === "ctc")) {
        ctcTotalRaw = value;
        ctcTotalPaise = parseAmount(value);
        evidence.push({ field: "ctcTotal", page, excerpt });
      } else if (!joiningDateRaw && lower === "joining date") {
        joiningDateRaw = value;
        joiningDate = parseHumanDate(value);
        evidence.push({ field: "joiningDate", page, excerpt });
      }
    };

    for (const { page, tokens } of pageTokens) {
      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (!company && /private limited|inc\.|corp\.|labs|systems/i.test(tok) && tok.length < 70) {
          company = tok;
          evidence.push({ field: "company", page, excerpt: tok });
        }

        const colonMatch = tok.match(/^([^:]{2,32}):\s+(.+)$/);
        if (colonMatch) {
          recordField(colonMatch[1], colonMatch[2], page, tok);
          continue;
        }

        if (i + 1 < tokens.length) {
          recordField(tok, tokens[i + 1], page, `${tok}\n${tokens[i + 1]}`);
        }
      }
    }

    return { pages: extractedPages, data: {
      status: "EXTRACTED",
      provider: "local-pdf-parser",
      reference,
      company,
      candidate,
      roleTitle,
      currency,
      payPeriod,
      fixedPayPaise,
      fixedPayRaw,
      variablePayPaise,
      variablePayRaw,
      ctcTotalPaise,
      ctcTotalRaw,
      joiningDate,
      joiningDateRaw,
      evidence: evidence.map((item) => ({ ...item, verification: "text-matched" })),
      pageCount: pages.length,
    }};
  } catch {
    return { pages: extractedPages, data: {
      status: "FAILED",
      provider: "local-pdf-parser",
      reference: null,
      company: null,
      candidate: null,
      roleTitle: null,
      currency: null,
      payPeriod: null,
      fixedPayPaise: null,
      fixedPayRaw: null,
      variablePayPaise: null,
      variablePayRaw: null,
      ctcTotalPaise: null,
      ctcTotalRaw: null,
      joiningDate: null,
      joiningDateRaw: null,
      evidence: [],
      pageCount: 0,
    }};
  }
}
