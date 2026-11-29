import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import { extractOfferFromPdf, type ExtractedOfferData } from "./extractor";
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
  extraction_status: string | null;
  extracted_json: string | null;
}

function fail(code: UploadFailureCode, message: string): UploadResultErr {
  return { ok: false, code, message };
}

function sanitizeFilename(raw: string): string {
  const base = path.basename(raw || "offer-letter.pdf").replace(/[^\w.\- ]+/g, "_");
  if (!base.toLowerCase().endsWith(".pdf")) {
    return `${base}.pdf`;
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
    return fail("INVALID_FILE", "Choose a PDF file to upload.");
  }

  if (input.bytes.length > MAX_UPLOAD_BYTES) {
    return fail("FILE_TOO_LARGE", "PDF files must be 10 MB or smaller.");
  }

  const lowerName = (input.filename || "").toLowerCase();
  const isPdfMime =
    input.mime === "application/pdf" ||
    input.mime === "application/x-pdf" ||
    (input.mime === "" && lowerName.endsWith(".pdf"));
  const hasPdfHeader =
    input.bytes.length >= 5 &&
    input.bytes.subarray(0, 5).toString("ascii") === "%PDF-";

  if (!isPdfMime || !hasPdfHeader) {
    return fail(
      "NOT_A_PDF",
      "Only valid PDF documents (with %PDF- header) are accepted.",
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
  const storageKey = `${documentId}.pdf`;
  const targetPath = path.join(STORAGE_DIR, storageKey);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const safeFilename = sanitizeFilename(input.filename);
  const now = nowIso();

  const existingDuplicate = db
    .prepare(
      `SELECT s.id
         FROM candidate_submissions s
         JOIN documents d ON d.id = s.document_id
        WHERE s.candidate_user_id = ? AND d.sha256 = ?
        ORDER BY s.created_at ASC
        LIMIT 1`,
    )
    .get(actor.id, sha256) as { id: string } | undefined;

  const isDuplicate = Boolean(existingDuplicate);
  const extraction = await extractOfferFromPdf(input.bytes);

  mkdirSync(STORAGE_DIR, { recursive: true });
  writeFileSync(targetPath, input.bytes);

  try {
    transaction(db, () => {
      db.prepare(
        `INSERT INTO documents
           (id, owner_user_id, org_id, offer_id, filename, mime, byte_size, sha256, storage_key, created_at)
         VALUES (?, ?, NULL, ?, ?, 'application/pdf', ?, ?, ?, ?)`,
      ).run(
        documentId,
        actor.id,
        linkedOfferId,
        safeFilename,
        input.bytes.length,
        sha256,
        storageKey,
        now,
      );

      db.prepare(
        `INSERT INTO candidate_submissions
           (id, candidate_user_id, offer_id, claimed_company, claimed_reference, claimed_role_title,
            document_id, verification_status, notes, is_duplicate, duplicate_of_submission_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING_VERIFICATION', NULL, ?, ?, ?, ?)`,
      ).run(
        submissionId,
        actor.id,
        linkedOfferId,
        company,
        input.claimedReference?.trim() || extraction.reference || null,
        input.claimedRoleTitle?.trim() || extraction.roleTitle || null,
        documentId,
        isDuplicate ? 1 : 0,
        existingDuplicate?.id ?? null,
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
          offerId: linkedOfferId,
          claimedCompany: company,
          claimedReference: input.claimedReference?.trim() || extraction.reference || null,
          sha256,
          byteSize: input.bytes.length,
          verificationStatus: "PENDING_VERIFICATION",
          isDuplicate,
          duplicateOf: existingDuplicate?.id ?? null,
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
          ? `Your PDF for ${company} (${safeFilename}) matches an earlier upload and is flagged as a duplicate.`
          : `Your PDF for ${company} (${safeFilename}) is stored privately and awaiting verification.`,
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
              s.duplicate_of_submission_id, s.created_at, s.updated_at,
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
              s.duplicate_of_submission_id, s.created_at, s.updated_at,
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
