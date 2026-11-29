// Phase 3 completion test: candidate upload, tracking, role-restricted
// status transitions, accepted version recording, and in-app notifications.
// Assumes Phase 2 (OT-001) has already been run or runs after check:phase2.
//
//   npm run check:phase3

import { readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "demo1234";
const DB_PATH = path.join(process.env.OFFERTRUST_DATA_DIR || path.join(process.cwd(), "var"), "offertrust.db");
const FIXTURE_PDF = path.join(process.cwd(), "fixtures", "OT-001-v1.pdf");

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
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .find((value) => value.startsWith("ot_session="));
}

async function main() {
  await waitForServer();

  const aishaCookie = await login("aisha@demo.offertrust");
  const rohanCookie = await login("rohan@demo.offertrust");
  const priyaCookie = await login("hr@nexoralabs.example");
  const danielCookie = await login("hr@zephyrsystems.example");

  // 1. Non-PDF upload is rejected cleanly
  {
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set(
      "file",
      new File([Buffer.from("not a real pdf")], "fake.pdf", {
        type: "application/pdf",
      }),
    );
    const res = await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });
    const loc = res.headers.get("location") ?? "";
    record(
      "invalid PDF upload is rejected server-side",
      res.status === 303 && loc.includes("error=NOT_A_PDF"),
      `status ${res.status} -> ${loc}`,
    );
  }

  // 2. HR cannot upload as a candidate (403)
  {
    const pdfBytes = readFileSync(FIXTURE_PDF);
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set("file", new File([pdfBytes], "OT-001-v1.pdf", { type: "application/pdf" }));
    const res = await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: { cookie: priyaCookie },
    });
    record("HR cannot use candidate upload route (403)", res.status === 403, `status ${res.status}`);
  }

  // 3. Candidate A uploads sample PDF -> starts as PENDING_VERIFICATION
  let uploadedDocId = null;
  {
    const pdfBytes = readFileSync(FIXTURE_PDF);
    const form = new FormData();
    form.set("claimed_company", "Nexora Labs");
    form.set("claimed_reference", "OT-001");
    form.set("claimed_role_title", "Software Engineer (SDE-1)");
    form.set("file", new File([pdfBytes], "aisha-copy.pdf", { type: "application/pdf" }));
    const res = await fetch(BASE + "/api/app/submissions", {
      method: "POST",
      body: form,
      redirect: "manual",
      headers: { cookie: aishaCookie },
    });
    const loc = res.headers.get("location") ?? "";
    record(
      "Candidate A uploads sample PDF",
      res.status === 303 && loc.includes("uploaded=1"),
      `status ${res.status} -> ${loc}`,
    );
  }

  // 4. Refreshing /app shows the Pending Verification submission
  {
    const res = await fetch(BASE + "/app", { headers: { cookie: aishaCookie } });
    const html = await res.text();
    const checkDb = new DatabaseSync(DB_PATH, { readOnly: true });
    const latestSub = checkDb
      .prepare(
        "SELECT document_id FROM candidate_submissions WHERE candidate_user_id = 'user-aisha' ORDER BY created_at DESC LIMIT 1",
      )
      .get();
    checkDb.close();
    uploadedDocId = latestSub?.document_id ?? null;
    record(
      "Candidate A refreshes /app and sees Pending Verification",
      res.status === 200 &&
        html.includes("Pending Verification") &&
        html.includes("aisha-copy.pdf") &&
        Boolean(uploadedDocId) &&
        html.includes(`/api/documents/${uploadedDocId}`),
      `doc=${uploadedDocId}`,
    );
  }

  // 5. Candidate A can open uploaded PDF; Candidate B gets 403 and sees no metadata
  {
    const aRes = await fetch(`${BASE}/api/documents/${uploadedDocId}`, {
      headers: { cookie: aishaCookie },
    });
    const bDocRes = await fetch(`${BASE}/api/documents/${uploadedDocId}`, {
      headers: { cookie: rohanCookie },
    });
    const bAppRes = await fetch(`${BASE}/app`, {
      headers: { cookie: rohanCookie },
    });
    const bHtml = await bAppRes.text();
    record(
      "Candidate A opens uploaded PDF (200), Candidate B denied (403)",
      aRes.status === 200 && bDocRes.status === 403,
      `owner=${aRes.status}, other=${bDocRes.status}`,
    );
    record(
      "Candidate B sees no submission metadata on /app",
      !bHtml.includes("aisha-copy.pdf"),
      `leaked=${bHtml.includes("aisha-copy.pdf")}`,
    );
  }

  // Locate OT-001 offer id and current version id
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const offer = db
    .prepare("SELECT id, current_version_id, status FROM offers WHERE reference = 'OT-001'")
    .get();
  db.close();

  if (!offer) {
    record("OT-001 exists for status transition checks", false, "missing OT-001");
  } else {
    // 6. Candidate cannot mark JOINED (invalid transition)
    {
      const res = await fetch(`${BASE}/api/app/offers/${offer.id}/status`, {
        method: "POST",
        body: new URLSearchParams({ status: "JOINED" }),
        redirect: "manual",
        headers: {
          cookie: aishaCookie,
          "content-type": "application/x-www-form-urlencoded",
        },
      });
      const loc = res.headers.get("location") ?? "";
      record(
        "Candidate cannot mark offer JOINED",
        res.status === 303 && loc.includes("error=INVALID_TRANSITION"),
        `status ${res.status} -> ${loc}`,
      );
    }

    // 7. Candidate B cannot change Candidate A's offer status (403)
    {
      const res = await fetch(`${BASE}/api/app/offers/${offer.id}/status`, {
        method: "POST",
        body: new URLSearchParams({ status: "ACCEPTED" }),
        redirect: "manual",
        headers: {
          cookie: rohanCookie,
          "content-type": "application/x-www-form-urlencoded",
        },
      });
      record("Candidate B cannot accept Candidate A's offer (403)", res.status === 403, `status ${res.status}`);
    }

    // 8. Candidate A accepts OT-001 v1 -> records accepted_version_id & keeps submission PENDING_VERIFICATION
    {
      const res = await fetch(`${BASE}/api/app/offers/${offer.id}/status`, {
        method: "POST",
        body: new URLSearchParams({
          status: "ACCEPTED",
          version_id: offer.current_version_id,
        }),
        redirect: "manual",
        headers: {
          cookie: aishaCookie,
          "content-type": "application/x-www-form-urlencoded",
        },
      });
      const loc = res.headers.get("location") ?? "";

      const checkDb = new DatabaseSync(DB_PATH, { readOnly: true });
      const updated = checkDb
        .prepare("SELECT status, accepted_version_id FROM offers WHERE id = ?")
        .get(offer.id);
      const pendingSub = checkDb
        .prepare(
          `SELECT s.verification_status
             FROM candidate_submissions s
             JOIN users u ON u.id = s.candidate_user_id
            WHERE u.email = 'aisha@demo.offertrust'
            ORDER BY s.created_at DESC
            LIMIT 1`,
        )
        .get();
      const hrNotif = checkDb
        .prepare(
          `SELECT n.title
             FROM notifications n
             JOIN users u ON u.id = n.user_id
            WHERE u.email = 'hr@nexoralabs.example' AND n.type = 'OFFER_STATUS'
            ORDER BY n.created_at DESC
            LIMIT 1`,
        )
        .get();
      checkDb.close();

      record(
        "Candidate A accepts OT-001 and records accepted_version_id",
        res.status === 303 &&
          loc.includes("status=ACCEPTED") &&
          updated?.status === "ACCEPTED" &&
          updated?.accepted_version_id === offer.current_version_id,
        `status=${updated?.status}, accepted_version_id=${updated?.accepted_version_id}`,
      );
      record(
        "Accepting a version never marks uploaded letter verified",
        pendingSub?.verification_status === "PENDING_VERIFICATION",
        `verification_status=${pendingSub?.verification_status}`,
      );
      record(
        "Issuing HR receives in-app notification",
        Boolean(hrNotif?.title?.includes("ACCEPTED")),
        `notif=${hrNotif?.title}`,
      );
    }

    // 9. Company B HR cannot mark Company A's offer JOINED (403)
    {
      const res = await fetch(`${BASE}/api/hr/offers/${offer.id}/status`, {
        method: "POST",
        body: new URLSearchParams({ status: "JOINED" }),
        redirect: "manual",
        headers: {
          cookie: danielCookie,
          "content-type": "application/x-www-form-urlencoded",
        },
      });
      record("Company B HR cannot mark Company A's offer JOINED (403)", res.status === 403, `status ${res.status}`);
    }

    // 10. Company A HR marks ACCEPTED -> JOINED & notifies Candidate A
    {
      const res = await fetch(`${BASE}/api/hr/offers/${offer.id}/status`, {
        method: "POST",
        body: new URLSearchParams({ status: "JOINED" }),
        redirect: "manual",
        headers: {
          cookie: priyaCookie,
          "content-type": "application/x-www-form-urlencoded",
        },
      });
      const loc = res.headers.get("location") ?? "";
      const checkDb = new DatabaseSync(DB_PATH, { readOnly: true });
      const updated = checkDb
        .prepare("SELECT status FROM offers WHERE id = ?")
        .get(offer.id);
      const candNotif = checkDb
        .prepare(
          `SELECT n.title
             FROM notifications n
             JOIN users u ON u.id = n.user_id
            WHERE u.email = 'aisha@demo.offertrust' AND n.type = 'OFFER_STATUS'
            ORDER BY n.created_at DESC
            LIMIT 1`,
        )
        .get();
      checkDb.close();

      record(
        "Company A HR marks offer JOINED and notifies candidate",
        res.status === 303 &&
          loc.includes("status=JOINED") &&
          updated?.status === "JOINED" &&
          Boolean(candNotif?.title?.includes("JOINED")),
        `status=${updated?.status}, notif=${candNotif?.title}`,
      );
    }
  }

  console.log(`\nOfferTrust Phase 3 checks against ${BASE}\n`);
  for (const r of results) {
    console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name.padEnd(56)} ${r.detail}`);
  }
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n${passedCount}/${results.length} passed\n`);
  process.exit(passedCount === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
