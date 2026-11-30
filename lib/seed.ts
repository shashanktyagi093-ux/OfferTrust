import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { FIXTURES_DIR, STORAGE_DIR } from "./paths";
import { hashPassword } from "./password";

export const DEMO_PASSWORD = "demo1234";

const SEED_USERS = [
  {
    id: "user-aisha",
    email: "aisha@demo.offertrust",
    name: "Aisha Rahman",
    role: "CANDIDATE",
  },
  {
    id: "user-rohan",
    email: "rohan@demo.offertrust",
    name: "Rohan Mehta",
    role: "CANDIDATE",
  },
  {
    id: "user-hr-a",
    email: "hr@nexoralabs.example",
    name: "Priya Menon",
    role: "HR",
  },
  {
    id: "user-hr-b",
    email: "hr@zephyrsystems.example",
    name: "Daniel Vaz",
    role: "HR",
  },
  {
    id: "user-admin",
    email: "admin@offertrust.demo",
    name: "Mira Kapoor",
    role: "ADMIN",
  },
  {
    id: "user-coord",
    email: "coordinator@offertrust.demo",
    name: "Dev Sharma",
    role: "COORDINATOR",
  },
] as const;

function buildFallbackFixturePdf(): Buffer {
  const lines = [
    "Nexora Labs - Offer of Employment",
    "Reference: OT-001",
    "Candidate: Aisha Rahman",
    "Role: Software Engineer (SDE-1)",
    "Fixed Pay: INR 10,00,000 per annum",
    "Variable Pay: Up to INR 2,00,000 per annum",
    "Total CTC: INR 12,00,000 per annum",
    "Joining Date: 1 February 2027",
  ];
  const ops = lines
    .map((line, i) => `BT /F1 11 Tf 50 ${760 - i * 18} Td (${line}) Tj ET`)
    .join("\n");
  const obj1 = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  const obj2 = "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n";
  const obj3 =
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n";
  const obj4 = `4 0 obj\n<< /Length ${ops.length} >>\nstream\n${ops}\nendstream\nendobj\n`;
  const obj5 = "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";
  const body = `%PDF-1.4\n${obj1}${obj2}${obj3}${obj4}${obj5}%%EOF\n`;
  return Buffer.from(body, "utf8");
}

/**
 * Deterministic demo seed. Fictional companies, fictional candidates.
 * Runs once; delete `var/` (npm run db:reset) to rebuild from scratch.
 */
export function ensureSeed(db: DatabaseSync): void {
  const existing = db.prepare("SELECT COUNT(*) AS count FROM users").get() as {
    count: number;
  };
  if (existing.count > 0) return;

  const fixturePath = path.join(FIXTURES_DIR, "OT-001-v1.pdf");
  const bytes = existsSync(fixturePath)
    ? readFileSync(fixturePath)
    : buildFallbackFixturePdf();

  const createdAt = "2026-11-12T09:30:00.000Z";
  const passwordHash = hashPassword(DEMO_PASSWORD);

  db.exec("BEGIN");
  try {
    const insertOrg = db.prepare(
      `INSERT INTO organizations (id, name, slug, approval_status, website, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    insertOrg.run(
      "org-nexora",
      "Nexora Labs",
      "nexora-labs",
      "APPROVED",
      "https://nexoralabs.example",
      createdAt,
    );
    insertOrg.run(
      "org-zephyr",
      "Zephyr Systems",
      "zephyr-systems",
      "PENDING",
      "https://zephyrsystems.example",
      createdAt,
    );
    // Third organization exists only so the admin approval workflow can be
    // demonstrated without disturbing the Zephyr privacy fixture.
    insertOrg.run(
      "org-fintrail",
      "Fintrail",
      "fintrail",
      "PENDING",
      "https://fintrail.example",
      createdAt,
    );

    const insertUser = db.prepare(
      `INSERT INTO users (id, email, name, password_hash, platform_role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const user of SEED_USERS) {
      insertUser.run(
        user.id,
        user.email,
        user.name,
        passwordHash,
        user.role,
        createdAt,
      );
    }

    const insertMembership = db.prepare(
      `INSERT INTO memberships (id, user_id, org_id, org_role, is_authorized_issuer, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    // Company A: HR user is an authorized issuer for the approved organization.
    insertMembership.run(
      "membership-hr-a",
      "user-hr-a",
      "org-nexora",
      "HR",
      1,
      createdAt,
    );
    // Company B: separate recruiter, different organization, no issuer rights.
    insertMembership.run(
      "membership-hr-b",
      "user-hr-b",
      "org-zephyr",
      "RECRUITER",
      0,
      createdAt,
    );

    // The letter Aisha received from Nexora. It is pre-staged on the issuing
    // organization but not yet linked to an offer record - Phase 2 issuance
    // attaches it to OT-001 v1.
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const storageKey = "doc-ot001-v1.pdf";
    writeFileSync(path.join(STORAGE_DIR, storageKey), bytes);

    db.prepare(
      `INSERT INTO documents
         (id, owner_user_id, org_id, offer_id, filename, mime, byte_size, sha256, storage_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      "doc-ot001-v1",
      "user-aisha",
      "org-nexora",
      null,
      "OT-001-v1.pdf",
      "application/pdf",
      bytes.byteLength,
      sha256,
      storageKey,
      createdAt,
    );

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
