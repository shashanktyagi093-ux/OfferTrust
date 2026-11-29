import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { SHAREABLE_FIELDS, type ShareableField } from "./types";
import { getDb } from "./db";
import { formatPaise } from "./money";
import { DATA_DIR } from "./paths";
import { nowIso } from "./time";

function getSigningKey(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;

  const keyFile = path.join(DATA_DIR, ".receipt-key");
  if (existsSync(keyFile)) {
    const existing = readFileSync(keyFile, "utf8").trim();
    if (existing.length >= 32) return existing;
  }

  mkdirSync(DATA_DIR, { recursive: true });
  const generated = randomBytes(32).toString("hex");
  writeFileSync(keyFile, generated, { mode: 0o600 });
  return generated;
}

interface ReceiptPayload {
  grantId: string;
  offerId: string;
  versionId: string;
  iat: string;
}

function signPayload(encodedPayload: string): string {
  return createHmac("sha256", getSigningKey())
    .update(encodedPayload)
    .digest("base64url");
}

export function createConsentReceiptToken(
  grantId: string,
  candidateUserId: string,
): string | null {
  const row = getDb()
    .prepare(
      `SELECT id, offer_id, version_id, candidate_user_id, revoked_at, expires_at
         FROM consent_grants
        WHERE id = ? AND candidate_user_id = ?`,
    )
    .get(grantId, candidateUserId) as
    | {
        id: string;
        offer_id: string;
        version_id: string;
        revoked_at: string | null;
        expires_at: string;
      }
    | undefined;

  if (!row || row.revoked_at || row.expires_at <= nowIso()) {
    return null;
  }

  const payload: ReceiptPayload = {
    grantId: row.id,
    offerId: row.offer_id,
    versionId: row.version_id,
    iat: nowIso(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export type VerifyReceiptResult =
  | {
      ok: true;
      receipt: {
        grantId: string;
        candidateName: string;
        recipientOrgName: string;
        offerReference: string;
        versionNo: number;
        isSuperseded: boolean;
        contentHash: string;
        issuedAt: string;
        expiresAt: string;
        allowedFields: ShareableField[];
        fields: Partial<Record<ShareableField, string>>;
      };
    }
  | {
      ok: false;
      code:
        | "MALFORMED"
        | "INVALID_SIGNATURE"
        | "NOT_FOUND"
        | "REVOKED"
        | "EXPIRED";
      message: string;
    };

export function verifyConsentReceiptToken(rawToken: string): VerifyReceiptResult {
  const trimmed = rawToken.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      ok: false,
      code: "MALFORMED",
      message: "Receipt token format is invalid.",
    };
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = signPayload(encodedPayload);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return {
      ok: false,
      code: "INVALID_SIGNATURE",
      message:
        "HMAC-SHA256 signature verification failed. This receipt may have been altered.",
    };
  }

  let payload: Partial<ReceiptPayload>;
  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as Partial<ReceiptPayload>;
  } catch {
    return {
      ok: false,
      code: "MALFORMED",
      message: "Receipt payload could not be decoded.",
    };
  }

  if (!payload.grantId || !payload.offerId || !payload.versionId) {
    return {
      ok: false,
      code: "MALFORMED",
      message: "Receipt payload is missing required identifiers.",
    };
  }

  const row = getDb()
    .prepare(
      `SELECT g.id AS grant_id, g.allowed_fields_json, g.expires_at, g.revoked_at,
              g.version_id, o.reference AS offer_reference, o.status, o.current_version_id,
              issuing.name AS issuing_org_name,
              recipient.name AS recipient_org_name,
              c.name AS candidate_name,
              v.version_no, v.role_title, v.location, v.ctc_total_paise,
              v.fixed_pay_paise, v.variable_pay_paise, v.joining_date,
              v.issued_at, v.content_hash
         FROM consent_grants g
         JOIN offers o ON o.id = g.offer_id
         JOIN organizations issuing ON issuing.id = o.org_id
         JOIN organizations recipient ON recipient.id = g.recipient_org_id
         JOIN users c ON c.id = g.candidate_user_id
         JOIN offer_versions v ON v.id = g.version_id
        WHERE g.id = ? AND g.offer_id = ? AND g.version_id = ?`,
    )
    .get(payload.grantId, payload.offerId, payload.versionId) as
    | {
        grant_id: string;
        allowed_fields_json: string;
        expires_at: string;
        revoked_at: string | null;
        version_id: string;
        offer_reference: string;
        status: string;
        current_version_id: string | null;
        issuing_org_name: string;
        recipient_org_name: string;
        candidate_name: string;
        version_no: number;
        role_title: string;
        location: string | null;
        ctc_total_paise: number;
        fixed_pay_paise: number;
        variable_pay_paise: number;
        joining_date: string;
        issued_at: string;
        content_hash: string;
      }
    | undefined;

  if (!row) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "No matching consent grant exists in the OfferTrust ledger.",
    };
  }

  if (row.revoked_at) {
    return {
      ok: false,
      code: "REVOKED",
      message:
        "This verification receipt was revoked by the candidate. Shared fields are no longer available.",
    };
  }

  if (row.expires_at <= nowIso()) {
    return {
      ok: false,
      code: "EXPIRED",
      message: "This verification receipt has expired.",
    };
  }

  const allowed = (JSON.parse(row.allowed_fields_json) as ShareableField[]).filter(
    (f) => (SHAREABLE_FIELDS as readonly string[]).includes(f),
  );
  const allowedSet = new Set(allowed);

  const fields: Partial<Record<ShareableField, string>> = {};
  if (allowedSet.has("existence_only")) {
    fields.existence_only = "Verified offer held on OfferTrust";
  }
  if (allowedSet.has("company")) fields.company = row.issuing_org_name;
  if (allowedSet.has("role_title")) {
    fields.role_title = row.location
      ? `${row.role_title} (${row.location})`
      : row.role_title;
  }
  if (allowedSet.has("ctc_total")) {
    fields.ctc_total = formatPaise(row.ctc_total_paise);
  }
  if (allowedSet.has("fixed_pay")) {
    fields.fixed_pay = formatPaise(row.fixed_pay_paise);
  }
  if (allowedSet.has("variable_pay")) {
    fields.variable_pay = formatPaise(row.variable_pay_paise);
  }
  if (allowedSet.has("joining_date")) fields.joining_date = row.joining_date;
  if (allowedSet.has("status")) fields.status = row.status;

  return {
    ok: true,
    receipt: {
      grantId: row.grant_id,
      candidateName: row.candidate_name,
      recipientOrgName: row.recipient_org_name,
      offerReference: row.offer_reference,
      versionNo: row.version_no,
      isSuperseded:
        Boolean(row.current_version_id) &&
        row.current_version_id !== row.version_id,
      contentHash: row.content_hash,
      issuedAt: row.issued_at,
      expiresAt: row.expires_at,
      allowedFields: allowed,
      fields,
    },
  };
}
