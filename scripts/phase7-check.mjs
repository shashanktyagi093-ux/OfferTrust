// Phase 7 completion test: fraud reporting, privacy isolation, admin
// investigation + blacklisting, appeals, and blacklist lifting.
//
//   npm run check:phase7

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
  const rohanCookie = await login("rohan@demo.offertrust");
  const adminCookie = await login("admin@offertrust.demo");

  // 1. Candidate A submits a private fraud report
  let reportId = null;
  {
    const res = await fetch(BASE + "/api/reports", {
      method: "POST",
      body: new URLSearchParams({
        subject_label: "Fake Staffing Co (OT-999)",
        category: "FEE_DEMAND",
        evidence_text:
          "Requested INR 5,000 processing fee at fake-pay@upi alongside a forged letter.",
      }),
      redirect: "manual",
      headers: {
        cookie: aishaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const row = db
      .prepare("SELECT id, status FROM fraud_reports ORDER BY created_at DESC LIMIT 1")
      .get();
    db.close();
    reportId = row?.id ?? null;

    record(
      "Candidate A submits private fraud report (starts OPEN)",
      res.status === 303 &&
        (res.headers.get("location") ?? "").includes("reported=1") &&
        row?.status === "OPEN",
      `reportId=${reportId}, status=${row?.status}`,
    );
  }

  // 2. Candidate B cannot view Candidate A's fraud report on /app
  {
    const res = await fetch(BASE + "/app", { headers: { cookie: rohanCookie } });
    const html = await res.text();
    record(
      "Candidate B cannot see Candidate A's fraud report",
      res.status === 200 && !html.includes("Fake Staffing Co"),
      `leaked=${html.includes("Fake Staffing Co")}`,
    );
  }

  // 3. Candidate cannot call admin fraud decision (403)
  {
    const res = await fetch(`${BASE}/api/admin/reports/${reportId}/decision`, {
      method: "POST",
      body: new URLSearchParams({
        decision: "CONFIRMED_BLACKLISTED",
        reason: "Unauthorized candidate attempt",
      }),
      redirect: "manual",
      headers: {
        cookie: aishaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });
    record(
      "Candidate cannot decide fraud reports (403)",
      res.status === 403,
      `status ${res.status}`,
    );
  }

  // 4. Admin confirms & blacklists the reported entity
  {
    const res = await fetch(`${BASE}/api/admin/reports/${reportId}/decision`, {
      method: "POST",
      body: new URLSearchParams({
        decision: "CONFIRMED_BLACKLISTED",
        reason: "Verified payment demand and forged offer reference.",
      }),
      redirect: "manual",
      headers: {
        cookie: adminCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const rep = db
      .prepare("SELECT status FROM fraud_reports WHERE id = ?")
      .get(reportId);
    const bl = db
      .prepare("SELECT status FROM blacklist_entries WHERE report_id = ?")
      .get(reportId);
    db.close();

    record(
      "Admin confirms fraud and creates ACTIVE blacklist entry",
      res.status === 303 &&
        rep?.status === "CONFIRMED_BLACKLISTED" &&
        bl?.status === "ACTIVE",
      `report=${rep?.status}, blacklist=${bl?.status}`,
    );
  }

  // 5. Appeal submission + Admin resolves appeal (LIFT_BLACKLIST)
  {
    const appealRes = await fetch(`${BASE}/api/reports/${reportId}/appeal`, {
      method: "POST",
      body: new URLSearchParams({
        appeal_text: "Submitting clarification and updated domain ownership records.",
      }),
      redirect: "manual",
      headers: {
        cookie: aishaCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const resolveRes = await fetch(`${BASE}/api/admin/reports/${reportId}/appeal`, {
      method: "POST",
      body: new URLSearchParams({
        outcome: "LIFT_BLACKLIST",
        resolution_reason: "Verified appeal evidence; lifting blacklist entry.",
      }),
      redirect: "manual",
      headers: {
        cookie: adminCookie,
        "content-type": "application/x-www-form-urlencoded",
      },
    });

    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const rep = db
      .prepare("SELECT status FROM fraud_reports WHERE id = ?")
      .get(reportId);
    const bl = db
      .prepare("SELECT status FROM blacklist_entries WHERE report_id = ?")
      .get(reportId);
    db.close();

    record(
      "Report moves through appeal and resolution, lifting blacklist",
      appealRes.status === 303 &&
        resolveRes.status === 303 &&
        rep?.status === "APPEAL_RESOLVED" &&
        bl?.status === "LIFTED",
      `report=${rep?.status}, blacklist=${bl?.status}`,
    );
  }

  console.log(`\nOfferTrust Phase 7 checks against ${BASE}\n`);
  for (const r of results) {
    console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name.padEnd(60)} ${r.detail}`);
  }
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n${passedCount}/${results.length} passed\n`);
  process.exit(passedCount === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
