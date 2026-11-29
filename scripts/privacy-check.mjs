// Edge-case, privacy, historical-version, and AI-explanation verification suite.
// Runs at the end of check-all.mjs (after phase1..phase7) against the isolated server.
//
//   npm run check:all

import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PDFDocument } from "pdf-lib";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "demo1234";
const DB_PATH = path.join(
  process.env.OFFERTRUST_DATA_DIR || path.join(process.cwd(), "var"),
  "offertrust.db",
);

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

async function buildBlankPdf() {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function main() {
  const aishaCookie = await login("aisha@demo.offertrust");
  const rohanCookie = await login("rohan@demo.offertrust");
  const priyaCookie = await login("hr@nexoralabs.example");
  const danielCookie = await login("hr@zephyrsystems.example");

  // 1. Downloadable demo samples & /demo route
  const sampleBuffers = {};
  {
    const demoPage = await fetch(BASE + "/demo");
    let allPdfOk = demoPage.status === 200;
    for (const id of ["original", "altered", "revision", "missing"]) {
      const res = await fetch(`${BASE}/api/demo/samples/${id}`);
      const buf = Buffer.from(await res.arrayBuffer());
      sampleBuffers[id] = buf;
      if (res.status !== 200 || buf.subarray(0, 5).toString("ascii") !== "%PDF-") {
        allPdfOk = false;
      }
    }
    record(
      "/demo and all 4 downloadable sample PDFs return 200 valid PDFs",
      allPdfOk,
      `demo=${demoPage.status}, samples=${Object.keys(sampleBuffers).length}`,
    );
  }

  // 2. Missing annexure sample -> salary unknown, manual review required
  {
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set("claimed_reference", "OT-001");
    form.set(
      "file",
      new File([sampleBuffers.missing], "OT-001-missing-annexure.pdf", {
        type: "application/pdf",
      }),
    );
    const res = await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });

    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const latest = db
      .prepare(
        `SELECT s.id, s.verification_status, e.extracted_json
           FROM candidate_submissions s
           JOIN submission_extractions e ON e.submission_id = s.id
          ORDER BY s.created_at DESC LIMIT 1`,
      )
      .get();
    db.close();
    const ext = latest?.extracted_json ? JSON.parse(latest.extracted_json) : null;

    const hrHtml = await (
      await fetch(BASE + "/hr", { headers: { cookie: priyaCookie } })
    ).text();

    record(
      "Missing annexure leaves salary unknown and routes to manual review",
      res.status === 303 &&
        latest?.verification_status === "PENDING_VERIFICATION" &&
        ext?.fixedPayPaise === null &&
        ext?.ctcTotalPaise === null &&
        hrHtml.includes("manual review required"),
      `fixed=${ext?.fixedPayPaise}, ctc=${ext?.ctcTotalPaise}`,
    );
  }

  // 3. Scanned / blank PDF (no text layer) -> MANUAL_REVIEW without failing upload
  {
    const blankPdf = await buildBlankPdf();
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set("claimed_reference", "OT-999-UNLINKED");
    form.set(
      "file",
      new File([blankPdf], "scanned-blank.pdf", { type: "application/pdf" }),
    );
    const res = await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });

    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const latest = db
      .prepare(
        `SELECT s.verification_status, e.status AS ext_status
           FROM candidate_submissions s
           JOIN submission_extractions e ON e.submission_id = s.id
          ORDER BY s.created_at DESC LIMIT 1`,
      )
      .get();
    db.close();

    const hrHtml = await (
      await fetch(BASE + "/hr", { headers: { cookie: priyaCookie } })
    ).text();

    record(
      "Scanned PDF without text layer enters MANUAL_REVIEW and requires issuer confirmation",
      res.status === 303 &&
        latest?.verification_status === "PENDING_VERIFICATION" &&
        latest?.ext_status === "MANUAL_REVIEW" &&
        hrHtml.includes("Issuer confirmation required"),
      `extStatus=${latest?.ext_status}`,
    );
  }

  // 4. Genuine historical v1 uploaded AFTER v2 was issued -> Matches v1 · Superseded + duplicate test
  {
    for (const name of ["OT-001-v1-after-v2.pdf", "OT-001-v1-after-v2-dup.pdf"]) {
      const form = new FormData();
      form.set("claimed_company", "Nexora Labs");
      form.set("claimed_reference", "OT-001");
      form.set(
        "file",
        new File([sampleBuffers.original], name, {
          type: "application/pdf",
        }),
      );
      await fetch(BASE + "/api/app/submissions", {
        method: "POST",
        body: form,
        redirect: "manual",
        headers: { cookie: aishaCookie },
      });
    }

    const hrHtml = await (
      await fetch(BASE + "/hr", { headers: { cookie: priyaCookie } })
    ).text();
    const appHtml = await (
      await fetch(BASE + "/app", { headers: { cookie: aishaCookie } })
    ).text();

    record(
      "Genuine v1 uploaded after v2 is recognized as Matches v1 · Superseded + duplicate flagged",
      hrHtml.includes("Matches v1") &&
        hrHtml.includes("Superseded by v2") &&
        appHtml.includes("Matches an earlier upload"),
      `matchedV1=${hrHtml.includes("Matches v1")}, dup=${appHtml.includes("Matches an earlier upload")}`,
    );
  }

  // 5. Wrong candidate uploads genuine OT-001 -> Recipient account mismatch flagged
  {
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set("claimed_reference", "OT-001");
    form.set(
      "file",
      new File([sampleBuffers.original], "wrong-candidate-upload.pdf", {
        type: "application/pdf",
      }),
    );
    await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: { cookie: rohanCookie },
    });

    const hrHtml = await (
      await fetch(BASE + "/hr", { headers: { cookie: priyaCookie } })
    ).text();

    record(
      "Wrong candidate uploading genuine OT-001 flags Recipient account mismatch",
      hrHtml.includes("Recipient account") && hrHtml.includes("Rohan Mehta"),
      `flagged=${hrHtml.includes("Recipient account")}`,
    );
  }

  // 6. Altered split sample + Explain this discrepancy endpoint
  {
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set("claimed_reference", "OT-001");
    form.set(
      "file",
      new File([sampleBuffers.altered], "OT-001-altered-sample.pdf", {
        type: "application/pdf",
      }),
    );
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

    const explainRes = await fetch(
      `${BASE}/api/hr/submissions/${latest.id}/explain`,
      {
        method: "POST",
        headers: { cookie: priyaCookie },
      },
    );
    const explainJson = await explainRes.json();

    record(
      "Explain this discrepancy endpoint returns grounded explanation and source passages",
      explainRes.status === 200 &&
        typeof explainJson.explanation === "string" &&
        explainJson.explanation.includes("split") &&
        Array.isArray(explainJson.passages) &&
        explainJson.passages.length > 0,
      `provider=${explainJson.provider}, passages=${explainJson.passages?.length}`,
    );
  }

  // 7. Revoked sharing notice shown to Company B without leaking private fields
  {
    const hrHtml = await (
      await fetch(BASE + "/hr", { headers: { cookie: danielCookie } })
    ).text();
    record(
      "Company B sees revoked notice after consent revocation with zero private field leaks",
      hrHtml.includes("revoked or expired") &&
        !hrHtml.includes("Nexora Labs") &&
        !hrHtml.includes("₹12,00,000"),
      `revokedNotice=${hrHtml.includes("revoked or expired")}`,
    );
  }

  // 8. Audit verify API access boundary and live chain validation
  {
    const unauth = await fetch(BASE + "/api/audit/verify");
    const cand = await fetch(BASE + "/api/audit/verify", {
      headers: { cookie: aishaCookie },
    });
    const hr = await fetch(BASE + "/api/audit/verify", {
      headers: { cookie: priyaCookie },
    });
    const hrJson = await hr.json();
    record(
      "Audit verify API restricts access (401/403) and validates intact SHA-256 chain (200)",
      unauth.status === 401 &&
        cand.status === 403 &&
        hr.status === 200 &&
        hrJson.valid === true &&
        hrJson.entries > 0,
      `unauth=${unauth.status}, cand=${cand.status}, hr=${hr.status}, entries=${hrJson.entries}`,
    );
  }

  // 9. Signed Verification Receipt (/verify + /api/verify): signature, projection, tamper rejection & revocation
  {
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const offer = db
      .prepare("SELECT id, current_version_id FROM offers WHERE reference = 'OT-001'")
      .get();
    const zephyr = db
      .prepare("SELECT id FROM organizations WHERE slug = 'zephyr-systems'")
      .get();
    db.close();

    const form = new URLSearchParams();
    form.set("offer_id", offer.id);
    form.set("version_id", offer.current_version_id);
    form.set("recipient_org_id", zephyr.id);
    form.set("expires_in_days", "7");
    form.append("fields", "company");
    form.append("fields", "ctc_total");

    await fetch(BASE + "/api/app/consent", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: {
        cookie: aishaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const db2 = new DatabaseSync(DB_PATH, { readOnly: true });
    const latestGrant = db2
      .prepare("SELECT id FROM consent_grants ORDER BY created_at DESC LIMIT 1")
      .get();
    db2.close();

    const offerDetailHtml = await (
      await fetch(`${BASE}/app/offers/${offer.id}`, {
        headers: { cookie: aishaCookie },
      })
    ).text();

    const tokenMatch = offerDetailHtml.match(/\/verify\?token=([^"&]+)/);
    const token = tokenMatch ? decodeURIComponent(tokenMatch[1]) : "";

    const apiValid = await fetch(
      `${BASE}/api/verify?token=${encodeURIComponent(token)}`,
    );
    const apiValidJson = await apiValid.json();
    const pageValidHtml = await (
      await fetch(`${BASE}/verify?token=${encodeURIComponent(token)}`)
    ).text();

    // Tamper 1 char in signature
    const tampered = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
    const apiTampered = await fetch(
      `${BASE}/api/verify?token=${encodeURIComponent(tampered)}`,
    );

    // Revoke and check /api/verify returns REVOKED (403)
    await fetch(`${BASE}/api/app/consent/${latestGrant.id}/revoke`, {
      method: "POST",
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });
    const apiRevoked = await fetch(
      `${BASE}/api/verify?token=${encodeURIComponent(token)}`,
    );

    record(
      "Signed verification receipt enforces HMAC-SHA256, field projection, tamper check, and revocation",
      Boolean(token) &&
        apiValid.status === 200 &&
        apiValidJson?.receipt?.fields?.company === "Nexora Labs" &&
        !apiValidJson?.receipt?.fields?.fixed_pay &&
        pageValidHtml.includes("HMAC-SHA256 Verified") &&
        apiTampered.status === 400 &&
        apiRevoked.status === 403,
      `valid=${apiValid.status}, tampered=${apiTampered.status}, revoked=${apiRevoked.status}`,
    );
  }

  // 10. Candidate Fixed vs. Variable Comparator on /app
  {
    const aishaHtml = await (
      await fetch(BASE + "/app", { headers: { cookie: aishaCookie } })
    ).text();
    const rohanHtml = await (
      await fetch(BASE + "/app", { headers: { cookie: rohanCookie } })
    ).text();

    record(
      "Candidate dashboard renders Fixed vs. Variable comparator only for offer holder",
      aishaHtml.includes("Fixed vs. variable pay comparator") &&
        aishaHtml.includes("83% guaranteed") &&
        !rohanHtml.includes("83% guaranteed"),
      `aishaHasComp=${aishaHtml.includes("83% guaranteed")}, rohanLeaked=${rohanHtml.includes("83% guaranteed")}`,
    );
  }

  console.log(`\nOfferTrust Privacy & Edge-Case checks against ${BASE}\n`);
  for (const r of results) {
    console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name.padEnd(74)} ${r.detail}`);
  }
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n${passedCount}/${results.length} passed\n`);
  process.exit(passedCount === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
