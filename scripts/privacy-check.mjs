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

  // 11. PNG Image Upload (image-manual-review) + Semantic Duplicate Detection (SEMANTIC_MATCH)
  {
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
      0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
      0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00,
      0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    const imgForm = new FormData();
    imgForm.set("claimed_company", "VisualScan Labs");
    imgForm.set("claimed_reference", "IMG-001");
    imgForm.set("file", new Blob([pngBytes], { type: "image/png" }), "offer-scan.png");

    const imgRes = await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: imgForm,
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });

    const semBytes = Buffer.concat([
      sampleBuffers.original,
      Buffer.from("\n%SEMANTIC_VARIANT\n"),
    ]);
    const semForm = new FormData();
    semForm.set("claimed_company", "Nexora Labs");
    semForm.set("claimed_reference", "OT-001");
    semForm.set("file", new Blob([semBytes], { type: "application/pdf" }), "OT-001-reencoded.pdf");

    await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: semForm,
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });

    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const imgRow = db
      .prepare(
        `SELECT e.status AS extraction_status, e.provider, e.extracted_json
           FROM candidate_submissions s
           JOIN submission_extractions e ON e.submission_id = s.id
          WHERE s.claimed_reference = 'IMG-001'
          ORDER BY s.created_at DESC LIMIT 1`,
      )
      .get();
    const semRow = db
      .prepare(
        "SELECT is_duplicate, duplicate_reason FROM candidate_submissions WHERE claimed_company = 'Nexora Labs' ORDER BY created_at DESC LIMIT 1",
      )
      .get();
    db.close();

    const appHtml = await (
      await fetch(BASE + "/app", { headers: { cookie: aishaCookie } })
    ).text();

    record(
      "PNG image upload falls back safely to image-manual-review without failing",
      imgRes.status === 303 &&
        (imgRes.headers.get("location") ?? "").includes("uploaded=1") &&
        imgRow?.extraction_status === "MANUAL_REVIEW" &&
        imgRow?.provider === "image-manual-review" &&
        appHtml.includes("Open image"),
      `status=${imgRes.status}, ext=${imgRow?.extraction_status}, provider=${imgRow?.provider}`,
    );

    record(
      "Semantic duplicate detector flags re-encoded PDF with same employer & reference",
      semRow?.is_duplicate === 1 && semRow?.duplicate_reason === "SEMANTIC_MATCH",
      `dup=${semRow?.is_duplicate}, reason=${semRow?.duplicate_reason}`,
    );
  }

  // 12. Existence-only consent + /api/hr/cross-check privacy enforcement
  {
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const offer = db
      .prepare("SELECT id, current_version_id FROM offers WHERE reference = 'OT-001'")
      .get();
    const zephyr = db
      .prepare("SELECT id FROM organizations WHERE slug = 'zephyr-systems'")
      .get();
    db.close();

    const unauthCross = await fetch(`${BASE}/api/hr/cross-check?email=aisha@demo.offertrust`);
    const candCross = await fetch(`${BASE}/api/hr/cross-check?email=aisha@demo.offertrust`, {
      headers: { cookie: aishaCookie },
    });
    const preConsent = await fetch(`${BASE}/api/hr/cross-check?email=aisha@demo.offertrust`, {
      headers: { cookie: danielCookie },
    });
    const preJson = await preConsent.json();

    const form = new URLSearchParams();
    form.set("offer_id", offer.id);
    form.set("version_id", offer.current_version_id);
    form.set("recipient_org_id", zephyr.id);
    form.set("expires_in_days", "7");
    form.append("fields", "existence_only");

    await fetch(BASE + "/api/app/consent", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: {
        cookie: aishaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const postConsent = await fetch(`${BASE}/api/hr/cross-check?email=aisha@demo.offertrust`, {
      headers: { cookie: danielCookie },
    });
    const postJson = await postConsent.json();
    const danielHrHtml = await (
      await fetch(BASE + "/hr", { headers: { cookie: danielCookie } })
    ).text();

    const db2 = new DatabaseSync(DB_PATH, { readOnly: true });
    const latestGrant = db2
      .prepare("SELECT id FROM consent_grants ORDER BY created_at DESC LIMIT 1")
      .get();
    db2.close();
    if (latestGrant) {
      await fetch(`${BASE}/api/app/consent/${latestGrant.id}/revoke`, {
        method: "POST",
        redirect: "manual",
        headers: { cookie: aishaCookie },
      });
    }

    const first = postJson?.sharedOffers?.[0];
    record(
      "HR cross-check enforces auth, zero pre-consent leakage, and existence-only projection",
      unauthCross.status === 401 &&
        candCross.status === 403 &&
        preJson?.hasActiveConsent === false &&
        preJson?.sharedOffers?.length === 0 &&
        postJson?.hasActiveConsent === true &&
        first?.existence_only === true &&
        first?.company === null &&
        first?.ctc_total === null &&
        danielHrHtml.includes("Verified offer held on OfferTrust (detailed terms withheld by candidate)") &&
        !danielHrHtml.includes("Nexora Labs") &&
        !danielHrHtml.includes("12,00,000"),
      `preConsent=${preJson?.hasActiveConsent}, existenceOnly=${first?.existence_only}, company=${first?.company}`,
    );
  }

  // 13. Coordinator fraud report -> Blacklist issuance block (ORG_BLACKLISTED) -> Appeal & Lift
  {
    const coordCookie = await login("coordinator@offertrust.demo");
    const adminCookie = await login("admin@offertrust.demo");

    const coordHtml = await (
      await fetch(BASE + "/coordinator", { headers: { cookie: coordCookie } })
    ).text();

    const repRes = await fetch(BASE + "/api/reports", {
      method: "POST",
      body: new URLSearchParams({
        subject_label: "Nexora Labs",
        subject_email: "hr@nexoralabs.example",
        category: "TAMPERED_COMPENSATION",
        evidence_text: "Coordinator integrity audit check for active blacklist enforcement test.",
      }),
      redirect: "manual",
      headers: {
        cookie: coordCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const latestReport = db
      .prepare("SELECT id FROM fraud_reports ORDER BY created_at DESC LIMIT 1")
      .get();
    const offer = db
      .prepare("SELECT id FROM offers WHERE reference = 'OT-001'")
      .get();
    db.close();

    await fetch(`${BASE}/api/admin/reports/${latestReport.id}/decision`, {
      method: "POST",
      body: new URLSearchParams({
        decision: "CONFIRMED_BLACKLISTED",
        reason: "Temporary test blacklist enforcement during end-to-end audit.",
      }),
      redirect: "manual",
      headers: {
        cookie: adminCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const blacklistedHrHtml = await (
      await fetch(BASE + "/hr", { headers: { cookie: priyaCookie } })
    ).text();
    const blockedRevise = await fetch(`${BASE}/api/hr/offers/${offer.id}/revise`, {
      method: "POST",
      body: new URLSearchParams({
        fixed_pay: "1000000",
        variable_pay: "200000",
        joining_date: "2027-02-20",
      }),
      redirect: "manual",
      headers: {
        cookie: priyaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    await fetch(`${BASE}/api/reports/${latestReport.id}/appeal`, {
      method: "POST",
      body: new URLSearchParams({
        appeal_text: "Verification records reconciled and confirmed by compliance team.",
      }),
      redirect: "manual",
      headers: {
        cookie: priyaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    await fetch(`${BASE}/api/admin/reports/${latestReport.id}/appeal`, {
      method: "POST",
      body: new URLSearchParams({
        outcome: "LIFT_BLACKLIST",
        resolution_reason: "Compliance evidence verified; blacklist lifted cleanly.",
      }),
      redirect: "manual",
      headers: {
        cookie: adminCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const restoredHrHtml = await (
      await fetch(BASE + "/hr", { headers: { cookie: priyaCookie } })
    ).text();

    record(
      "Coordinator can file reports; active blacklist blocks HR revisions until appeal is lifted",
      coordHtml.includes("Placement &amp; fraud macro-analytics") &&
        (repRes.headers.get("location") ?? "").includes("/coordinator?reported=1") &&
        blacklistedHrHtml.includes("Active blacklist enforcement") &&
        blockedRevise.status === 303 &&
        (blockedRevise.headers.get("location") ?? "").includes("ORG_BLACKLISTED") &&
        !restoredHrHtml.includes("Active blacklist enforcement"),
      `repLoc=${repRes.headers.get("location")}, reviseLoc=${blockedRevise.headers.get("location")}`,
    );
  }

  // 14. Full Campus Demo Populator + Fixed vs Variable Transparency Benchmarks
  {
    const popRes = await fetch(BASE + "/api/demo/populate", {
      method: "POST",
      headers: { accept: "application/json" },
    });
    const popJson = await popRes.json();

    const transHtml = await (
      await fetch(BASE + "/transparency", { headers: { cookie: aishaCookie } })
    ).text();

    record(
      "One-click demo populator enables live Fixed vs Variable benchmarks without PII leaks",
      popRes.status === 200 &&
        popJson?.ok === true &&
        transHtml.includes("Fixed avg") &&
        transHtml.includes("Variable avg") &&
        transHtml.includes("Product Analyst") &&
        !transHtml.includes("aisha@demo.offertrust") &&
        !transHtml.includes("rohan@demo.offertrust"),
      `status=${popRes.status}, hasFixedAvg=${transHtml.includes("Fixed avg")}, hasProductSuppressed=${transHtml.includes("Product Analyst")}`,
    );
  }

  // 15. Reverse-proxy (Vercel x-forwarded-*) redirects, signed ot1. token & sign-out tombstone
  {
    const signInRes = await fetch(BASE + "/api/auth/sign-in", {
      method: "POST",
      body: new URLSearchParams({
        email: "aisha@demo.offertrust",
        password: PASSWORD,
      }),
      redirect: "manual",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-forwarded-host": "offer-trust-beta.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    const setCookies = signInRes.headers.getSetCookie();
    const sessionHeader = setCookies.find((c) => c.startsWith("ot_session=")) ?? "";
    const sessionCookie = sessionHeader.split(";")[0];

    const signOutRes = await fetch(BASE + "/api/auth/sign-out", {
      method: "POST",
      redirect: "manual",
      headers: {
        cookie: sessionCookie,
        "x-forwarded-host": "offer-trust-beta.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const revRow = db.prepare("SELECT COUNT(*) AS c FROM revoked_sessions").get();
    db.close();

    const reusedAppRes = await fetch(BASE + "/app", {
      redirect: "manual",
      headers: { cookie: sessionCookie },
    });

    record(
      "Signed ot1 session cookies, Vercel forwarded HTTPS redirects, and revocation tombstones work cleanly",
      signInRes.status === 303 &&
        signInRes.headers.get("location") === "https://offer-trust-beta.vercel.app/app" &&
        sessionCookie.startsWith("ot_session=ot1.") &&
        sessionHeader.includes("Secure") &&
        signOutRes.headers.get("location") === "https://offer-trust-beta.vercel.app/" &&
        (revRow?.c ?? 0) >= 1 &&
        reusedAppRes.status === 307,
      `loc=${signInRes.headers.get("location")}, ot1=${sessionCookie.startsWith("ot_session=ot1.")}, revoked=${revRow?.c}`,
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
