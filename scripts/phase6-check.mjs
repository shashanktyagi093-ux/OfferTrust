// Phase 6 completion test: recruiter access request, selective consent
// sharing, field-level server projection, revocation, and aggregate-only
// transparency benchmarks.
//
//   npm run check:phase6

import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "demo1234";
const DB_PATH = path.join(process.env.OFFERTRUST_DATA_DIR || path.join(process.cwd(), "var"), "offertrust.db");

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

async function main() {
  const aishaCookie = await login("aisha@demo.offertrust");
  const danielCookie = await login("hr@zephyrsystems.example");
  const coordCookie = await login("coordinator@offertrust.demo");

  // 1. Before consent, Zephyr Systems sees no shared offers for Aisha
  {
    const res = await fetch(BASE + "/hr", { headers: { cookie: danielCookie } });
    const html = await res.text();
    record(
      "Company B sees no shared offers before consent",
      res.status === 200 && !html.includes("12,00,000"),
      `status=${res.status}, leaked=${html.includes("12,00,000")}`,
    );
  }

  // 2. Company B requests access
  {
    const res = await fetch(BASE + "/api/hr/access-requests", {
      method: "POST",
      body: new URLSearchParams({
        candidate_email: "aisha@demo.offertrust",
        purpose: "Verify competing offer before final call",
      }),
      redirect: "manual",
      headers: {
        cookie: danielCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });
    const appRes = await fetch(BASE + "/app", { headers: { cookie: aishaCookie } });
    const appHtml = await appRes.text();
    record(
      "Company B requests access and candidate sees pending request",
      res.status === 303 &&
        (res.headers.get("location") ?? "").includes("accessRequested=1") &&
        appHtml.includes("Zephyr Systems"),
      `status=${res.status}`,
    );
  }

  // 3. Candidate grants selective consent (ONLY company + ctc_total on v1)
  let grantId = null;
  {
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const offer = db
      .prepare("SELECT id FROM offers WHERE reference = 'OT-001'")
      .get();
    const v1 = db
      .prepare(
        "SELECT id FROM offer_versions WHERE offer_id = ? AND version_no = 1",
      )
      .get(offer.id);
    const zephyr = db
      .prepare("SELECT id FROM organizations WHERE slug = 'zephyr-systems'")
      .get();
    db.close();

    const form = new URLSearchParams();
    form.set("offer_id", offer.id);
    form.set("version_id", v1.id);
    form.set("recipient_org_id", zephyr.id);
    form.set("expires_in_days", "7");
    form.append("fields", "company");
    form.append("fields", "ctc_total");

    const grantRes = await fetch(BASE + "/api/app/consent", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: {
        cookie: aishaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const db2 = new DatabaseSync(DB_PATH, { readOnly: true });
    const gRow = db2
      .prepare("SELECT id FROM consent_grants ORDER BY created_at DESC LIMIT 1")
      .get();
    db2.close();
    grantId = gRow?.id ?? null;

    const hrRes = await fetch(BASE + "/hr", { headers: { cookie: danielCookie } });
    const hrHtml = await hrRes.text();

    record(
      "Company B sees ONLY shared fields (company + CTC), not unshared fixed/variable pay",
      grantRes.status === 303 &&
        hrHtml.includes("Nexora Labs") &&
        hrHtml.includes("₹12,00,000") &&
        !hrHtml.includes("₹10,00,000") &&
        !hrHtml.includes("₹2,00,000") &&
        !hrHtml.includes("Variable pay") &&
        !hrHtml.includes("/api/documents/"),
      `grantId=${grantId}, fixedLeaked=${hrHtml.includes("₹10,00,000")}`,
    );
  }

  // 4. Candidate revokes consent -> Company B immediately loses access
  {
    const revRes = await fetch(`${BASE}/api/app/consent/${grantId}/revoke`, {
      method: "POST",
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });
    const hrRes = await fetch(BASE + "/hr", { headers: { cookie: danielCookie } });
    const hrHtml = await hrRes.text();
    record(
      "Revoking consent immediately hides shared offer from Company B",
      revRes.status === 303 &&
        !hrHtml.includes("12,00,000") &&
        !hrHtml.includes("Nexora Labs"),
      `status=${revRes.status}, leaked=${hrHtml.includes("12,00,000")}`,
    );
  }

  // 5. Transparency dashboard suppresses groups < MIN_GROUP_SIZE
  {
    const res = await fetch(BASE + "/transparency", {
      headers: { cookie: coordCookie },
    });
    const html = await res.text();
    record(
      "Transparency dashboard suppresses <2 offer groups without exposing individual pay",
      res.status === 200 &&
        html.includes("Suppressed") &&
        !html.includes("Aisha Rahman") &&
        !html.includes("12,00,000"),
      `status=${res.status}, suppressed=${html.includes("Suppressed")}`,
    );
  }

  console.log(`\nOfferTrust Phase 6 checks against ${BASE}\n`);
  for (const r of results) {
    console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name.padEnd(64)} ${r.detail}`);
  }
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n${passedCount}/${results.length} passed\n`);
  process.exit(passedCount === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
