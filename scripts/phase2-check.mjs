// Phase 2 completion test: organization approval + official issuance.
// Assumes a freshly seeded database (npm run db:reset) and a running server.
//
//   npm run dev
//   npm run db:reset        # stop the server first if it holds the DB
//   npm run check:phase2

import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "demo1234";
const DB_PATH = path.join(process.env.OFFERTRUST_DATA_DIR || path.join(process.cwd(), "var"), "offertrust.db");
const DOC_ID = "doc-ot001-v1";

const results = [];
const record = (name, passed, detail) => results.push({ name, passed, detail });

async function waitForServer() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE + "/", { redirect: "manual" });
      if (response.status < 500) return;
    } catch {
      // keep waiting
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Server not ready at ${BASE}`);
}

async function login(email) {
  const response = await fetch(BASE + "/api/auth/sign-in", {
    method: "POST",
    body: new URLSearchParams({ email, password: PASSWORD }),
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded" },
  });
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .find((value) => value.startsWith("ot_session="));
  return cookie;
}

async function get(pathname, cookie) {
  return fetch(BASE + pathname, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
}

async function post(pathname, cookie, fields) {
  return fetch(BASE + pathname, {
    method: "POST",
    body: new URLSearchParams(fields),
    redirect: "manual",
    headers: {
      cookie: cookie ?? "",
      "content-type": "application/x-www-form-urlencoded",
    },
  });
}

function issueFields(overrides = {}) {
  return {
    reference: "OT-001",
    candidateEmail: "aisha@demo.offertrust",
    roleTitle: "Software Engineer (SDE-1)",
    level: "SDE-1",
    location: "Bengaluru, India",
    employmentType: "Full-time, permanent",
    currency: "INR",
    payPeriod: "ANNUAL",
    fixedPay: "10,00,000",
    variablePay: "2,00,000",
    joiningBonus: "0",
    equityValue: "0",
    joiningDate: "2027-02-01",
    ...overrides,
  };
}

function errorCode(response) {
  const location = response.headers.get("location") ?? "";
  try {
    return new URL(location).searchParams.get("error");
  } catch {
    return null;
  }
}

async function main() {
  await waitForServer();

  const aisha = await login("aisha@demo.offertrust");
  const rohan = await login("rohan@demo.offertrust");
  const hrA = await login("hr@nexoralabs.example");
  const hrB = await login("hr@zephyrsystems.example");
  const admin = await login("admin@offertrust.demo");

  // 1. Only an HR account can reach the issuance endpoint.
  const candidateAttempt = await post("/api/hr/offers", aisha, issueFields());
  record(
    "candidate cannot call issuance (403)",
    candidateAttempt.status === 403,
    `status ${candidateAttempt.status}`,
  );

  const anonymousAttempt = await post("/api/hr/offers", null, issueFields());
  record(
    "signed-out issuance redirects to sign-in",
    anonymousAttempt.status === 303 &&
      (anonymousAttempt.headers.get("location") ?? "").includes("/sign-in"),
    `status ${anonymousAttempt.status}`,
  );

  // 2. Company B: valid HR session, not an authorized issuer, other org.
  const crossOrgIssue = await post("/api/hr/offers", hrB, issueFields());
  record(
    "Company B cannot issue on Company A's behalf",
    crossOrgIssue.status === 303 && errorCode(crossOrgIssue) === "NOT_AUTHORIZED",
    `status ${crossOrgIssue.status}, error=${errorCode(crossOrgIssue)}`,
  );

  // 3. Admin workflow: short reasons are rejected, real decisions are recorded.
  const shortReason = await post(
    "/api/admin/organizations/org-fintrail/decision",
    admin,
    { decision: "APPROVED", reason: "ok" },
  );
  record(
    "admin decision requires a written reason",
    shortReason.status === 303 && errorCode(shortReason) === "INVALID_REASON",
    `status ${shortReason.status}, error=${errorCode(shortReason)}`,
  );

  const hrDecision = await post(
    "/api/admin/organizations/org-fintrail/decision",
    hrA,
    { decision: "APPROVED", reason: "Attempted by a non-admin account" },
  );
  record(
    "HR cannot approve an organization (403)",
    hrDecision.status === 403,
    `status ${hrDecision.status}`,
  );

  const approve = await post(
    "/api/admin/organizations/org-fintrail/decision",
    admin,
    {
      decision: "APPROVED",
      reason: "Verified CIN, domain ownership and HR identity documents",
    },
  );
  record(
    "admin approves a pending organization",
    approve.status === 303 &&
      (approve.headers.get("location") ?? "").includes("decision=approved"),
    `status ${approve.status} -> ${approve.headers.get("location")}`,
  );

  const adminPage = await get("/admin", admin);
  const adminHtml = await adminPage.text();
  record(
    "approval is persisted and visible",
    adminHtml.includes("Fintrail") && adminHtml.includes("Verified CIN"),
    `status ${adminPage.status}`,
  );

  // 4. Company A issues OT-001 v1 through the same endpoint the form uses.
  const issue = await post("/api/hr/offers", hrA, issueFields());
  const issueLocation = issue.headers.get("location") ?? "";
  record(
    "Company A publishes OT-001 v1",
    issue.status === 303 && issueLocation.includes("issued=OT-001"),
    `status ${issue.status} -> ${issueLocation}`,
  );

  // 5. The candidate can retrieve it, with the right money and version.
  const candidateHome = await get("/app", aisha);
  const candidateHtml = await candidateHome.text();
  const offerId = candidateHtml.match(/\/app\/offers\/([0-9a-f-]{36})/)?.[1] ?? null;

  record(
    "candidate sees OT-001 with INR 12,00,000 CTC",
    candidateHome.status === 200 &&
      candidateHtml.includes("OT-001") &&
      candidateHtml.includes("12,00,000") &&
      Boolean(offerId),
    `status ${candidateHome.status}, offerId=${offerId ? "found" : "missing"}`,
  );

  const detail = offerId ? await get(`/app/offers/${offerId}`, aisha) : null;
  const detailHtml = detail ? await detail.text() : "";
  record(
    "candidate retrieves the v1 record and terms",
    Boolean(detail) &&
      detail.status === 200 &&
      detailHtml.includes("Version history") &&
      detailHtml.includes("1 Feb 2027") &&
      detailHtml.includes("₹10,00,000"),
    `status ${detail?.status}, joining=${detailHtml.includes("1 Feb 2027")}, fixed=${detailHtml.includes("₹10,00,000")}`,
  );

  const letter = await get(`/api/documents/${DOC_ID}`, aisha);
  record(
    "candidate can open the official letter",
    letter.status === 200 && letter.headers.get("content-type") === "application/pdf",
    `status ${letter.status}`,
  );

  // 6. Cross-organization isolation on the record itself.
  const hrBRecord = offerId ? await get(`/hr/offers/${offerId}`, hrB) : null;
  record(
    "Company B cannot open Company A's offer record (404)",
    hrBRecord?.status === 404,
    `status ${hrBRecord?.status}`,
  );

  const rohanRecord = offerId ? await get(`/app/offers/${offerId}`, rohan) : null;
  record(
    "Candidate B cannot open the record (404)",
    rohanRecord?.status === 404,
    `status ${rohanRecord?.status}`,
  );

  const hrARecord = offerId ? await get(`/hr/offers/${offerId}`, hrA) : null;
  record(
    "Company A opens its own record with audit trail",
    hrARecord?.status === 200 &&
      (await hrARecord.text()).includes("Audit trail"),
    `status ${hrARecord?.status}`,
  );

  // 7. Reference uniqueness is issuer-scoped.
  const duplicate = await post("/api/hr/offers", hrA, issueFields());
  record(
    "duplicate reference is rejected",
    duplicate.status === 303 && errorCode(duplicate) === "REFERENCE_EXISTS",
    `status ${duplicate.status}, error=${errorCode(duplicate)}`,
  );

  // 8. Data-level guarantees, checked against the database file directly.
  const db = new DatabaseSync(DB_PATH);
  let updateBlocked = false;
  try {
    db.prepare("UPDATE offer_versions SET fixed_pay_paise = 1").run();
  } catch (error) {
    updateBlocked = String(error).includes("append-only");
  }

  let deleteBlocked = false;
  try {
    db.prepare("DELETE FROM offer_versions").run();
  } catch (error) {
    deleteBlocked = String(error).includes("append-only");
  }

  record(
    "published versions cannot be edited (trigger)",
    updateBlocked,
    updateBlocked ? "UPDATE aborted" : "UPDATE succeeded - invariant broken",
  );
  record(
    "published versions cannot be deleted (trigger)",
    deleteBlocked,
    deleteBlocked ? "DELETE aborted" : "DELETE succeeded - invariant broken",
  );

  const version = db
    .prepare(
      `SELECT version_no, fixed_pay_paise, variable_pay_paise, ctc_total_paise,
              joining_date, document_id
         FROM offer_versions ORDER BY version_no ASC LIMIT 1`,
    )
    .get();

  record(
    "stored amounts use integer paise and match the form",
    version?.fixed_pay_paise === 100_000_000 &&
      version?.variable_pay_paise === 20_000_000 &&
      version?.ctc_total_paise === 120_000_000 &&
      version?.joining_date === "2027-02-01",
    JSON.stringify(version),
  );

  const auditRows = db
    .prepare("SELECT * FROM audit_events ORDER BY seq ASC")
    .all();
  const { createHash } = await import("node:crypto");
  let prev = "0".repeat(64);
  let chainValid = auditRows.length >= 2;
  for (const row of auditRows) {
    const expected = createHash("sha256")
      .update(
        [
          prev,
          row.action,
          row.entity_type,
          row.entity_id,
          row.actor_user_id ?? "",
          row.actor_role,
          row.payload_json,
          row.created_at,
        ].join("|"),
      )
      .digest("hex");
    if (row.prev_hash !== prev || row.entry_hash !== expected) {
      chainValid = false;
      break;
    }
    prev = row.entry_hash;
  }

  record(
    "audit chain is intact",
    chainValid,
    `${auditRows.length} entries`,
  );

  db.close();

  const failures = results.filter((result) => !result.passed);
  console.log(`\nOfferTrust Phase 2 checks against ${BASE}\n`);
  for (const result of results) {
    console.log(
      `${result.passed ? "PASS" : "FAIL"}  ${result.name.padEnd(56)} ${result.detail}`,
    );
  }
  console.log(
    `\n${results.length - failures.length}/${results.length} passed${failures.length ? ` - ${failures.length} failing` : ""}\n`,
  );

  process.exit(failures.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
