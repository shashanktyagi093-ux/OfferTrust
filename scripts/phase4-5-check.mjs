// Phase 4 & 5 completion test: PDF extraction with source evidence,
// duplicate detection, tampered-PDF discrepancy detection, HR verification
// decisions, and the Revised Offer Timeline (v1 -> v2).
//
//   npm run check:phase4-5

import { readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PDFDocument, StandardFonts } from "pdf-lib";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "demo1234";
const DB_PATH = path.join(process.env.OFFERTRUST_DATA_DIR || path.join(process.cwd(), "var"), "offertrust.db");
const FIXTURE_PDF = path.join(process.cwd(), "fixtures", "OT-001-v1.pdf");

const results = [];
const record = (name, passed, detail) => results.push({ name, passed, detail });

async function login(email) {
  const response = await fetch(BASE + "/api/auth/sign-in", {
    method: "POST",
    body: new URLSearchParams({ email, password: PASSWORD }),
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded" },
  });
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .find((value) => value.startsWith("ot_session="));
}

async function buildEditedPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const lines = [
    "NEXORA LABS PRIVATE LIMITED",
    "Reference: OT-001",
    "Candidate: Aisha Rahman",
    "Role: Software Engineer (SDE-1)",
    "Currency: INR",
    "Pay period: Annual",
    "Fixed pay: INR 12,00,000",
    "Variable pay (up to): INR 0",
    "Total CTC: INR 12,00,000",
    "Joining date: 1 February 2027",
  ];
  let y = 780;
  for (const line of lines) {
    page.drawText(line, { x: 56, y, size: 11, font });
    y -= 20;
  }
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function main() {
  const aishaCookie = await login("aisha@demo.offertrust");
  const priyaCookie = await login("hr@nexoralabs.example");
  const danielCookie = await login("hr@zephyrsystems.example");

  // 1. Verify extraction on Phase 3 submission
  {
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const ext = db
      .prepare(
        "SELECT status, extracted_json FROM submission_extractions ORDER BY created_at DESC LIMIT 1",
      )
      .get();
    db.close();
    const parsed = ext?.extracted_json ? JSON.parse(ext.extracted_json) : null;
    record(
      "PDF extraction captures fixed/variable/CTC + page evidence",
      ext?.status === "EXTRACTED" &&
        parsed?.fixedPayPaise === 100000000 &&
        parsed?.variablePayPaise === 20000000 &&
        parsed?.ctcTotalPaise === 120000000 &&
        parsed?.joiningDate === "2027-02-01" &&
        Array.isArray(parsed?.evidence) &&
        parsed.evidence.length >= 6,
      `status=${ext?.status}, fixed=${parsed?.fixedPayPaise}, evidence=${parsed?.evidence?.length}`,
    );
  }

  // 2. Re-upload identical v1 PDF -> flagged as duplicate
  let dupSubId = null;
  {
    const pdfBytes = readFileSync(FIXTURE_PDF);
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set("claimed_reference", "OT-001");
    form.set("file", new File([pdfBytes], "OT-001-duplicate.pdf", { type: "application/pdf" }));
    const res = await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const latest = db
      .prepare(
        "SELECT id, is_duplicate, duplicate_of_submission_id FROM candidate_submissions ORDER BY created_at DESC LIMIT 1",
      )
      .get();
    db.close();
    dupSubId = latest?.id ?? null;
    record(
      "Re-uploading identical PDF is flagged as duplicate",
      res.status === 303 &&
        latest?.is_duplicate === 1 &&
        Boolean(latest?.duplicate_of_submission_id),
      `is_duplicate=${latest?.is_duplicate}, dupOf=${latest?.duplicate_of_submission_id}`,
    );
  }

  // 3. Upload edited PDF (claims 12L fixed instead of 10L fixed) -> flags discrepancy on /hr
  let editedSubId = null;
  {
    const editedBytes = await buildEditedPdf();
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set("claimed_reference", "OT-001");
    form.set("file", new File([editedBytes], "OT-001-edited.pdf", { type: "application/pdf" }));
    await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });

    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const latest = db
      .prepare("SELECT id FROM candidate_submissions ORDER BY created_at DESC LIMIT 1")
      .get();
    db.close();
    editedSubId = latest?.id ?? null;

    const hrRes = await fetch(BASE + "/hr", { headers: { cookie: priyaCookie } });
    const hrHtml = await hrRes.text();
    record(
      "Edited PDF flags Fixed pay discrepancy beside source excerpt",
      hrRes.status === 200 &&
        hrHtml.includes("Discrepancies against official record") &&
        hrHtml.includes("Fixed pay") &&
        hrHtml.includes("10,00,000") &&
        hrHtml.includes("Fixed pay: INR 12,00,000"),
      `editedSubId=${editedSubId}`,
    );
  }

  // 4. Company B HR cannot verify Nexora's submission (403)
  {
    const res = await fetch(`${BASE}/api/hr/submissions/${editedSubId}/verify`, {
      method: "POST",
      body: new URLSearchParams({
        decision: "REJECTED",
        reason: "Unauthorized attempt",
      }),
      redirect: "manual",
      headers: {
        cookie: danielCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });
    record(
      "Company B HR cannot decide Company A submission (403/404)",
      res.status === 403 || res.status === 404,
      `status ${res.status}`,
    );
  }

  // 5. Company A HR rejects edited PDF and verifies duplicate/genuine PDF
  {
    const rejectRes = await fetch(`${BASE}/api/hr/submissions/${editedSubId}/verify`, {
      method: "POST",
      body: new URLSearchParams({
        decision: "REJECTED",
        reason: "Fixed pay in PDF (12L) contradicts official OT-001 v1 (10L fixed + 2L variable).",
      }),
      redirect: "manual",
      headers: {
        cookie: priyaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const verifyRes = await fetch(`${BASE}/api/hr/submissions/${dupSubId}/verify`, {
      method: "POST",
      body: new URLSearchParams({
        decision: "VERIFIED",
        reason: "Exact SHA-256 and terms match official OT-001 v1.",
      }),
      redirect: "manual",
      headers: {
        cookie: priyaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const rejRow = db
      .prepare("SELECT verification_status FROM candidate_submissions WHERE id = ?")
      .get(editedSubId);
    const verRow = db
      .prepare("SELECT verification_status FROM candidate_submissions WHERE id = ?")
      .get(dupSubId);
    db.close();

    record(
      "HR records REJECTED on tampered PDF and VERIFIED on genuine PDF",
      rejectRes.status === 303 &&
        verifyRes.status === 303 &&
        rejRow?.verification_status === "REJECTED" &&
        verRow?.verification_status === "VERIFIED",
      `edited=${rejRow?.verification_status}, genuine=${verRow?.verification_status}`,
    );
  }

  // 6. Company A HR publishes v2 revision (joining date -> 2027-02-15)
  {
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const offer = db
      .prepare("SELECT id FROM offers WHERE reference = 'OT-001'")
      .get();
    db.close();

    const revRes = await fetch(`${BASE}/api/hr/offers/${offer.id}/revise`, {
      method: "POST",
      body: new URLSearchParams({
        role_title: "Software Engineer (SDE-1)",
        joining_date: "2027-02-15",
        fixed_pay: "10,00,000",
        variable_pay: "2,00,000",
      }),
      redirect: "manual",
      headers: {
        cookie: priyaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const candDetail = await fetch(`${BASE}/app/offers/${offer.id}`, {
      headers: { cookie: aishaCookie },
    });
    const candHtml = await candDetail.text();

    record(
      "HR publishes v2 revision and timeline highlights joining date change",
      revRes.status === 303 &&
        (revRes.headers.get("location") ?? "").includes("revised=v2") &&
        candHtml.includes("Changed from v1") &&
        candHtml.includes("Joining date") &&
        candHtml.includes("15 Feb 2027"),
      `status=${revRes.status}, timelineHasV2=${candHtml.includes("Changed from v1")}`,
    );
  }

  console.log(`\nOfferTrust Phase 4 & 5 checks against ${BASE}\n`);
  for (const r of results) {
    console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name.padEnd(62)} ${r.detail}`);
  }
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n${passedCount}/${results.length} passed\n`);
  process.exit(passedCount === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
