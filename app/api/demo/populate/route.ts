import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

import { authenticate } from "@/lib/auth";
import { requestOfferAccess } from "@/lib/consent";
import { getDb } from "@/lib/db";
import { createDemoSample } from "@/lib/demo-samples";
import { submitFraudReport } from "@/lib/fraud";
import {
  decideOrganization,
  issueOffer,
  publishOfferRevision,
} from "@/lib/offers";
import { STORAGE_DIR } from "@/lib/paths";
import { DEMO_PASSWORD } from "@/lib/seed";
import { createCandidateSubmission } from "@/lib/submissions";
import type { SessionUser } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function loadSessionActor(email: string): SessionUser | null {
  const row = authenticate(email, DEMO_PASSWORD);
  if (!row) return null;
  const memberships = getDb()
    .prepare(
      `SELECT m.org_id, m.org_role, m.is_authorized_issuer,
              o.name AS org_name, o.approval_status
         FROM memberships m
         JOIN organizations o ON o.id = m.org_id
        WHERE m.user_id = ?`,
    )
    .all(row.id) as unknown as Array<
    Omit<SessionUser["memberships"][number], "is_authorized_issuer"> & {
      is_authorized_issuer: number;
    }
  >;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    platform_role: row.platform_role,
    memberships: memberships.map((m) => ({
      ...m,
      is_authorized_issuer: Boolean(m.is_authorized_issuer),
    })),
  };
}

function ensureUnlinkedDocument(input: {
  ownerUserId: string;
  orgId: string;
  filename: string;
  bytes: Buffer;
}) {
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT id FROM documents
        WHERE owner_user_id = ? AND org_id = ? AND offer_id IS NULL
        LIMIT 1`,
    )
    .get(input.ownerUserId, input.orgId) as { id: string } | undefined;
  if (existing) return existing.id;

  mkdirSync(STORAGE_DIR, { recursive: true });
  const id = `doc-${randomUUID()}`;
  const storageKey = `${id}.pdf`;
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  writeFileSync(path.join(STORAGE_DIR, storageKey), input.bytes);

  db.prepare(
    `INSERT INTO documents
       (id, owner_user_id, org_id, offer_id, filename, mime, byte_size, sha256, storage_key, created_at)
     VALUES (?, ?, ?, NULL, ?, 'application/pdf', ?, ?, ?, ?)`,
  ).run(
    id,
    input.ownerUserId,
    input.orgId,
    input.filename,
    input.bytes.byteLength,
    sha256,
    storageKey,
    new Date().toISOString(),
  );

  return id;
}

export async function POST(request: Request) {
  const admin = loadSessionActor("admin@offertrust.demo");
  const priya = loadSessionActor("hr@nexoralabs.example");
  const daniel = loadSessionActor("hr@zephyrsystems.example");
  const aisha = loadSessionActor("aisha@demo.offertrust");

  if (!admin || !priya || !daniel || !aisha) {
    return NextResponse.json(
      { ok: false, message: "Demo seed accounts are unavailable." },
      { status: 400 },
    );
  }

  const db = getDb();
  const actions: string[] = [];

  // 1. Approve pending Fintrail org
  const fintrail = db
    .prepare("SELECT approval_status FROM organizations WHERE id = 'org-fintrail'")
    .get() as { approval_status: string } | undefined;
  if (fintrail?.approval_status === "PENDING") {
    const res = decideOrganization(
      admin,
      "org-fintrail",
      "APPROVED",
      "Approved for PromptWars 2026 placement showcase.",
    );
    if (res.ok) actions.push("approved:Fintrail");
  }

  const originalBytes = Buffer.from(await createDemoSample("original"));
  const alteredBytes = Buffer.from(await createDemoSample("altered"));

  // 2. Ensure OT-001 (Aisha, Software Engineer) exists and has v1 + v2
  let ot001 = db
    .prepare(
      "SELECT id FROM offers WHERE org_id = 'org-nexora' AND reference = 'OT-001'",
    )
    .get() as { id: string } | undefined;

  if (!ot001) {
    const docId = ensureUnlinkedDocument({
      ownerUserId: aisha.id,
      orgId: "org-nexora",
      filename: "OT-001-v1.pdf",
      bytes: originalBytes,
    });
    const issued = issueOffer(priya, {
      orgId: "org-nexora",
      reference: "OT-001",
      candidateEmail: "aisha@demo.offertrust",
      documentId: docId,
      roleTitle: "Software Engineer (SDE-1)",
      level: "SDE-1",
      location: "Bengaluru",
      employmentType: "FULL_TIME",
      currency: "INR",
      payPeriod: "ANNUAL",
      fixedPayPaise: 100000000,
      variablePayPaise: 20000000,
      joiningBonusPaise: 0,
      equityValuePaise: 0,
      joiningDate: "2027-02-01",
    });
    if (issued.ok) {
      ot001 = { id: issued.offerId };
      actions.push("issued:OT-001-v1");
    }
  }

  if (ot001) {
    const vCount = db
      .prepare("SELECT COUNT(*) AS c FROM offer_versions WHERE offer_id = ?")
      .get(ot001.id) as { c: number };
    if (vCount.c < 2) {
      const rev = publishOfferRevision(priya, {
        offerId: ot001.id,
        roleTitle: "Software Engineer (SDE-1)",
        level: "SDE-1",
        location: "Bengaluru",
        employmentType: "FULL_TIME",
        currency: "INR",
        payPeriod: "ANNUAL",
        fixedPayPaise: 100000000,
        variablePayPaise: 20000000,
        joiningBonusPaise: 0,
        equityValuePaise: 0,
        joiningDate: "2027-02-15",
      });
      if (rev.ok) actions.push("revised:OT-001-v2");
    }
  }

  // 3. Issue OT-002 (Rohan, Software Engineer) so MIN_GROUP_SIZE=2 shows live benchmarks,
  // plus OT-003 (Aisha, Product Analyst) so a suppressed <2 bucket also displays.
  const rohan = db
    .prepare("SELECT id FROM users WHERE email = 'rohan@demo.offertrust'")
    .get() as { id: string } | undefined;

  const ot002 = db
    .prepare(
      "SELECT id FROM offers WHERE org_id = 'org-nexora' AND reference = 'OT-002'",
    )
    .get() as { id: string } | undefined;
  if (!ot002 && rohan) {
    const ot001RoleRow = db
      .prepare(
        `SELECT v.role_title
           FROM offers o
           JOIN offer_versions v ON v.id = o.current_version_id
          WHERE o.org_id = 'org-nexora' AND o.reference = 'OT-001'`,
      )
      .get() as { role_title: string } | undefined;
    const cohortRole = ot001RoleRow?.role_title ?? "Software Engineer (SDE-1)";

    const docId = ensureUnlinkedDocument({
      ownerUserId: rohan.id,
      orgId: "org-nexora",
      filename: "OT-002-rohan.pdf",
      bytes: originalBytes,
    });
    const res = issueOffer(priya, {
      orgId: "org-nexora",
      reference: "OT-002",
      candidateEmail: "rohan@demo.offertrust",
      documentId: docId,
      roleTitle: cohortRole,
      level: "SDE-1",
      location: "Bengaluru",
      employmentType: "FULL_TIME",
      currency: "INR",
      payPeriod: "ANNUAL",
      fixedPayPaise: 110000000,
      variablePayPaise: 20000000,
      joiningBonusPaise: 10000000,
      equityValuePaise: 0,
      joiningDate: "2027-02-10",
    });
    if (res.ok) actions.push("issued:OT-002");
  }

  const ot003 = db
    .prepare(
      "SELECT id FROM offers WHERE org_id = 'org-nexora' AND reference = 'OT-003'",
    )
    .get() as { id: string } | undefined;
  if (!ot003) {
    const docId = ensureUnlinkedDocument({
      ownerUserId: aisha.id,
      orgId: "org-nexora",
      filename: "OT-003-aisha-analyst.pdf",
      bytes: originalBytes,
    });
    const res = issueOffer(priya, {
      orgId: "org-nexora",
      reference: "OT-003",
      candidateEmail: "aisha@demo.offertrust",
      documentId: docId,
      roleTitle: "Product Analyst",
      level: "L1",
      location: "Hyderabad",
      employmentType: "FULL_TIME",
      currency: "INR",
      payPeriod: "ANNUAL",
      fixedPayPaise: 90000000,
      variablePayPaise: 10000000,
      joiningBonusPaise: 0,
      equityValuePaise: 0,
      joiningDate: "2027-03-01",
    });
    if (res.ok) actions.push("issued:OT-003");
  }

  // 4. Upload Aisha's historical v1 match + altered salary discrepancy submissions
  const subCount = db
    .prepare(
      "SELECT COUNT(*) AS c FROM candidate_submissions WHERE candidate_user_id = ?",
    )
    .get(aisha.id) as { c: number };
  if (subCount.c === 0 && ot001) {
    const s1 = await createCandidateSubmission(aisha, {
      claimedCompany: "Nexora Labs",
      claimedReference: "OT-001",
      claimedRoleTitle: "Software Engineer",
      offerId: ot001.id,
      filename: "OT-001-v1.pdf",
      mime: "application/pdf",
      bytes: originalBytes,
    });
    if (s1.ok) actions.push("submitted:original-v1");

    const s2 = await createCandidateSubmission(aisha, {
      claimedCompany: "Nexora Labs",
      claimedReference: "OT-001",
      claimedRoleTitle: "Software Engineer",
      offerId: ot001.id,
      filename: "OT-001-altered.pdf",
      mime: "application/pdf",
      bytes: alteredBytes,
    });
    if (s2.ok) actions.push("submitted:altered-ctc");
  }

  // 5. Request consent from Daniel (Zephyr Systems) if none exists
  const reqCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM access_requests
        WHERE requester_org_id = 'org-zephyr' AND candidate_user_id = ?`,
    )
    .get(aisha.id) as { c: number };
  if (reqCount.c === 0) {
    const req = requestOfferAccess(daniel, {
      requesterOrgId: "org-zephyr",
      candidateEmail: "aisha@demo.offertrust",
      purpose: "Verify competing Nexora Labs offer before final compensation call",
    });
    if (req.ok) actions.push("requested:zephyr-consent");
  }

  // 6. Seed one pending fraud investigation for Mira Admin
  const repCount = db
    .prepare("SELECT COUNT(*) AS c FROM fraud_reports")
    .get() as { c: number };
  if (repCount.c === 0) {
    const rep = submitFraudReport(aisha, {
      subjectLabel: "FinServe Recruitment Desk (Fake)",
      category: "FEE_DEMAND",
      evidenceText:
        "Demanded INR 15,000 verification deposit via personal UPI and sent an altered compensation annexure.",
      subjectEmail: "recruiter@finserve-fake.example",
    });
    if (rep.ok) actions.push("reported:fraud-case");
  }

  const accept = request.headers.get("accept") ?? "";
  if (accept.includes("application/json")) {
    return NextResponse.json({ ok: true, actions });
  }

  const origin = new URL(request.url).origin;
  return NextResponse.redirect(new URL("/demo?populated=1", origin), {
    status: 303,
  });
}
