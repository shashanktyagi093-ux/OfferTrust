import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import { extractOfferFromDocument, type ExtractedOfferData } from "./extractor";
import { STORAGE_DIR } from "./paths";
import { nowIso } from "./time";
import type { SessionUser, VerificationStatus } from "./types";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export type UploadFailureCode =
  | "NOT_AUTHORIZED"
  | "INVALID_COMPANY"
  | "INVALID_FILE"
  | "FILE_TOO_LARGE"
  | "NOT_A_PDF"
  | "OFFER_NOT_FOUND";

export interface UploadResultOk {
  ok: true;
  submissionId: string;
  documentId: string;
  sha256: string;
  isDuplicate: boolean;
  duplicateReason: "EXACT_FILE_HASH" | "SEMANTIC_MATCH" | null;
  extractionStatus: ExtractedOfferData["status"];
}

export interface UploadResultErr {
  ok: false;
  code: UploadFailureCode;
  message: string;
}

export type UploadResult = UploadResultOk | UploadResultErr;

export interface CandidateSubmissionInput {
  claimedCompany: string;
  claimedReference: string | null;
  claimedRoleTitle: string | null;
  offerId: string | null;
  filename: string;
  mime: string;
  bytes: Buffer;
}

export interface CandidateSubmissionRow {
  id: string;
  candidate_user_id: string;
  offer_id: string | null;
  claimed_company: string;
  claimed_reference: string | null;
  claimed_role_title: string | null;
  document_id: string;
  verification_status: VerificationStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  filename: string;
  byte_size: number;
  sha256: string;
  linked_offer_reference: string | null;
  is_duplicate: number;
  duplicate_of_submission_id: string | null;
  duplicate_reason: string | null;
  extraction_status: string | null;
  extracted_json: string | null;
}

function fail(code: UploadFailureCode, message: string): UploadResultErr {
  return { ok: false, code, message };
}

type DetectedFileType =
  | { mime: "application/pdf"; ext: ".pdf" }
  | { mime: "image/png"; ext: ".png" }
  | { mime: "image/jpeg"; ext: ".jpg" }
  | { mime: "image/webp"; ext: ".webp" };

function detectVerifiedFileType(
  bytes: Buffer,
  declaredMime: string,
  filename: string,
): DetectedFileType | null {
  const lower = (filename || "").toLowerCase();
  const isPdfHeader =
    bytes.length >= 5 && bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  if (
    isPdfHeader &&
    (declaredMime === "application/pdf" ||
      declaredMime === "application/x-pdf" ||
      (declaredMime === "" && lower.endsWith(".pdf")))
  ) {
    return { mime: "application/pdf", ext: ".pdf" };
  }

  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  if (isPng && (declaredMime === "image/png" || lower.endsWith(".png"))) {
    return { mime: "image/png", ext: ".png" };
  }

  // JPEG magic bytes: FF D8 FF
  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;
  if (
    isJpeg &&
    (declaredMime === "image/jpeg" ||
      declaredMime === "image/jpg" ||
      lower.endsWith(".jpg") ||
      lower.endsWith(".jpeg"))
  ) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }

  // WebP magic bytes: RIFF....WEBP
  const isWebp =
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP";
  if (isWebp && (declaredMime === "image/webp" || lower.endsWith(".webp"))) {
    return { mime: "image/webp", ext: ".webp" };
  }

  return null;
}

function sanitizeFilename(raw: string, fallbackExt: string): string {
  const base = path
    .basename(raw || `offer-letter${fallbackExt}`)
    .replace(/[^\w.\- ]+/g, "_");
  if (!path.extname(base)) {
    return `${base}${fallbackExt}`;
  }
  return base;
}

export async function createCandidateSubmission(
  actor: SessionUser,
  input: CandidateSubmissionInput,
): Promise<UploadResult> {
  if (actor.platform_role !== "CANDIDATE") {
    return fail("NOT_AUTHORIZED", "Only candidates can upload offer letters.");
  }

  const company = input.claimedCompany.trim();
  if (company.length < 2 || company.length > 120) {
    return fail(
      "INVALID_COMPANY",
      "Enter the issuing company name (2 to 120 characters).",
    );
  }

  if (!input.bytes || input.bytes.length === 0) {
    return fail("INVALID_FILE", "Choose a PDF or image file to upload.");
  }

  if (input.bytes.length > MAX_UPLOAD_BYTES) {
    return fail("FILE_TOO_LARGE", "Uploaded files must be 10 MB or smaller.");
  }

  const detected = detectVerifiedFileType(
    input.bytes,
    input.mime,
    input.filename,
  );
  if (!detected) {
    return fail(
      "NOT_A_PDF",
      "Only valid PDF (%PDF-) or PNG/JPEG/WebP image documents are accepted.",
    );
  }

  const db = getDb();
  let linkedOfferId: string | null = null;
  if (input.offerId && input.offerId.trim()) {
    const owned = db
      .prepare("SELECT id FROM offers WHERE id = ? AND candidate_user_id = ?")
      .get(input.offerId.trim(), actor.id) as { id: string } | undefined;
    if (!owned) {
      return fail(
        "OFFER_NOT_FOUND",
        "The selected offer record was not found for your account.",
      );
    }
    linkedOfferId = owned.id;
  }

  const documentId = `doc-${randomUUID()}`;
  const submissionId = `sub-${randomUUID()}`;
  const storageKey = `${documentId}${detected.ext}`;
  const targetPath = path.join(STORAGE_DIR, storageKey);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const safeFilename = sanitizeFilename(input.filename, detected.ext);
  const now = nowIso();

  const extraction = await extractOfferFromDocument(input.bytes, detected.mime);
  const effectiveRef = input.claimedReference?.trim() || extraction.reference || null;
  const effectiveRole = input.claimedRoleTitle?.trim() || extraction.roleTitle || null;

  // 1. Exact SHA-256 hash duplicate check
  const exactDuplicate = db
    .prepare(
      `SELECT s.id
         FROM candidate_submissions s
         JOIN documents d ON d.id = s.document_id
        WHERE s.candidate_user_id = ? AND d.sha256 = ?
        ORDER BY s.created_at ASC
        LIMIT 1`,
    )
    .get(actor.id, sha256) as { id: string } | undefined;

  // 2. Semantic metadata duplicate check (same candidate + company + reference or role+date)
  let semanticDuplicate: { id: string } | undefined;
  if (!exactDuplicate && effectiveRef) {
    semanticDuplicate = db
      .prepare(
        `SELECT id
           FROM candidate_submissions
          WHERE candidate_user_id = ?
            AND lower(claimed_company) = ?
            AND upper(claimed_reference) = ?
          ORDER BY created_at ASC
          LIMIT 1`,
      )
      .get(actor.id, company.toLowerCase(), effectiveRef.toUpperCase()) as
      | { id: string }
      | undefined;
  }
  if (!exactDuplicate && !semanticDuplicate && effectiveRole) {
    semanticDuplicate = db
      .prepare(
        `SELECT id
           FROM candidate_submissions
          WHERE candidate_user_id = ?
            AND lower(claimed_company) = ?
            AND lower(claimed_role_title) = ?
          ORDER BY created_at ASC
          LIMIT 1`,
      )
      .get(actor.id, company.toLowerCase(), effectiveRole.toLowerCase()) as
      | { id: string }
      | undefined;
  }

  const duplicateRow = exactDuplicate ?? semanticDuplicate;
  const isDuplicate = Boolean(duplicateRow);
  const duplicateReason: UploadResultOk["duplicateReason"] = exactDuplicate
    ? "EXACT_FILE_HASH"
    : semanticDuplicate
      ? "SEMANTIC_MATCH"
      : null;

  mkdirSync(STORAGE_DIR, { recursive: true });
  writeFileSync(targetPath, input.bytes);

  try {
    transaction(db, () => {
      db.prepare(
        `INSERT INTO documents
           (id, owner_user_id, org_id, offer_id, filename, mime, byte_size, sha256, storage_key, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        documentId,
        actor.id,
        linkedOfferId,
        safeFilename,
        detected.mime,
        input.bytes.length,
        sha256,
        storageKey,
        now,
      );

      db.prepare(
        `INSERT INTO candidate_submissions
           (id, candidate_user_id, offer_id, claimed_company, claimed_reference, claimed_role_title,
            document_id, verification_status, notes, is_duplicate, duplicate_of_submission_id,
            duplicate_reason, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', NULL, ?, ?, ?, ?, ?)`,
      ).run(
        submissionId,
        actor.id,
        linkedOfferId,
        company,
        effectiveRef,
        effectiveRole,
        documentId,
        isDuplicate ? 1 : 0,
        duplicateRow?.id ?? null,
        duplicateReason,
        now,
        now,
      );

      db.prepare(
        `INSERT INTO submission_extractions
           (id, submission_id, status, extracted_json, provider, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        `ext-${randomUUID()}`,
        submissionId,
        extraction.status,
        JSON.stringify(extraction),
        extraction.provider,
        now,
      );

      appendAudit(db, {
        actorUserId: actor.id,
        actorRole: actor.platform_role,
        action: "CANDIDATE_UPLOADED_LETTER",
        entityType: "candidate_submission",
        entityId: submissionId,
        payload: {
          documentId,
          mime: detected.mime,
          offerId: linkedOfferId,
          claimedCompany: company,
          claimedReference: effectiveRef,
          sha256,
          byteSize: input.bytes.length,
          verificationStatus: "PENDING_VERIFICATION",
          isDuplicate,
          duplicateReason,
          duplicateOf: duplicateRow?.id ?? null,
          extractionStatus: extraction.status,
        },
      });

      db.prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
         VALUES (?, ?, 'SUBMISSION_PENDING', ?, ?, '/app', ?)`,
      ).run(
        `notif-${randomUUID()}`,
        actor.id,
        isDuplicate
          ? "Duplicate offer letter uploaded (Pending Verification)"
          : "Offer letter uploaded (Pending Verification)",
        isDuplicate
          ? duplicateReason === "EXACT_FILE_HASH"
            ? `Your file for ${company} (${safeFilename}) matches an earlier upload by exact SHA-256 hash.`
            : `Your upload for ${company} (${safeFilename}) matches an earlier submission for the same role/reference.`
          : `Your letter for ${company} (${safeFilename}) is stored privately and awaiting verification.`,
        now,
      );
    });
  } catch (error) {
    try {
      unlinkSync(targetPath);
    } catch {
      // Ignore cleanup failure if file was never written.
    }
    throw error;
  }

  return {
    ok: true,
    submissionId,
    documentId,
    sha256,
    isDuplicate,
    duplicateReason,
    extractionStatus: extraction.status,
  };
}

export function listSubmissionsForCandidate(
  candidateUserId: string,
): CandidateSubmissionRow[] {
  const rows = getDb()
    .prepare(
      `SELECT s.id, s.candidate_user_id, s.offer_id, s.claimed_company,
              s.claimed_reference, s.claimed_role_title, s.document_id,
              s.verification_status, s.notes, s.is_duplicate,
              s.duplicate_of_submission_id, s.duplicate_reason,
              s.created_at, s.updated_at,
              d.filename, d.byte_size, d.sha256,
              o.reference AS linked_offer_reference,
              e.status AS extraction_status,
              e.extracted_json
         FROM candidate_submissions s
         JOIN documents d ON d.id = s.document_id
         LEFT JOIN offers o ON o.id = s.offer_id
         LEFT JOIN submission_extractions e ON e.submission_id = s.id
        WHERE s.candidate_user_id = ?
        ORDER BY s.created_at DESC`,
    )
    .all(candidateUserId) as unknown as CandidateSubmissionRow[];

  return rows.map((row) => ({ ...row }));
}

export function listSubmissionsForOffer(
  offerId: string,
  candidateUserId: string,
): CandidateSubmissionRow[] {
  const rows = getDb()
    .prepare(
      `SELECT s.id, s.candidate_user_id, s.offer_id, s.claimed_company,
              s.claimed_reference, s.claimed_role_title, s.document_id,
              s.verification_status, s.notes, s.is_duplicate,
              s.duplicate_of_submission_id, s.duplicate_reason,
              s.created_at, s.updated_at,
              d.filename, d.byte_size, d.sha256,
              o.reference AS linked_offer_reference,
              e.status AS extraction_status,
              e.extracted_json
         FROM candidate_submissions s
         JOIN documents d ON d.id = s.document_id
         LEFT JOIN offers o ON o.id = s.offer_id
         LEFT JOIN submission_extractions e ON e.submission_id = s.id
        WHERE s.offer_id = ? AND s.candidate_user_id = ?
        ORDER BY s.created_at DESC`,
    )
    .all(offerId, candidateUserId) as unknown as CandidateSubmissionRow[];

  return rows.map((row) => ({ ...row }));
}
