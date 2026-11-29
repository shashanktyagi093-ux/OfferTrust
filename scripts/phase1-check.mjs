// Phase 1 completion test. Runs against a live server (dev or prod).
//   npm run dev          # in one terminal
//   npm run check:phase1 # in another
// Set BASE_URL to test a different host (default http://localhost:3000).

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = "demo1234";
const DOC_ID = "doc-ot001-v1";

const results = [];

function record(name, passed, detail) {
  results.push({ name, passed, detail });
}

async function waitForServer() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE + "/", { redirect: "manual" });
      if (response.status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Server did not become ready at ${BASE}`);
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

  return { status: response.status, location: response.headers.get("location"), cookie };
}

async function get(path, cookie) {
  return fetch(BASE + path, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
}

async function main() {
  await waitForServer();

  // 1. Signed out: no session, no file.
  const anonymous = await get(`/api/documents/${DOC_ID}`);
  record(
    "signed out cannot read the letter (401)",
    anonymous.status === 401,
    `status ${anonymous.status}`,
  );

  const anonymousHome = await get("/app");
  record(
    "signed out is redirected from /app",
    anonymousHome.status === 307 &&
      (anonymousHome.headers.get("location") ?? "").includes("/sign-in"),
    `status ${anonymousHome.status} -> ${anonymousHome.headers.get("location")}`,
  );

  // 2. Candidate A: owns the letter.
  const aisha = await login("aisha@demo.offertrust");
  record(
    "Candidate A signs in",
    aisha.status === 303 && Boolean(aisha.cookie),
    `status ${aisha.status} -> ${aisha.location}`,
  );

  const ownerDoc = await get(`/api/documents/${DOC_ID}`, aisha.cookie);
  const ownerBytes = ownerDoc.ok ? (await ownerDoc.arrayBuffer()).byteLength : 0;
  record(
    "owner reads the PDF (200, real bytes)",
    ownerDoc.status === 200 &&
      ownerDoc.headers.get("content-type") === "application/pdf" &&
      ownerBytes > 1000,
    `status ${ownerDoc.status}, ${ownerBytes} bytes, cache=${ownerDoc.headers.get("cache-control")}`,
  );

  const aishaHome = await get("/app", aisha.cookie);
  const aishaHtml = await aishaHome.text();
  record(
    "Candidate A reaches the candidate screen",
    aishaHome.status === 200 && aishaHtml.includes("My offers"),
    `status ${aishaHome.status}`,
  );

  // 3. Candidate B: valid session, wrong person.
  const rohan = await login("rohan@demo.offertrust");
  const otherDoc = await get(`/api/documents/${DOC_ID}`, rohan.cookie);
  record(
    "Candidate B is denied the letter (403)",
    otherDoc.status === 403,
    `status ${otherDoc.status}`,
  );

  const rohanHome = await get("/app", rohan.cookie);
  const rohanHtml = await rohanHome.text();
  record(
    "Candidate B sees no offer metadata",
    rohanHome.status === 200 &&
      !rohanHtml.includes("OT-001") &&
      !rohanHtml.includes("Open letter"),
    `status ${rohanHome.status}, leaked=${rohanHtml.includes("OT-001")}`,
  );

  // 4. Company A HR: same organization as the issuer.
  const hrA = await login("hr@nexoralabs.example");
  const hrADoc = await get(`/api/documents/${DOC_ID}`, hrA.cookie);
  record(
    "Company A HR reads the letter (200)",
    hrADoc.status === 200,
    `status ${hrADoc.status}`,
  );

  const hrAHome = await get("/hr", hrA.cookie);
  const hrAHtml = await hrAHome.text();
  record(
    "Company A HR reaches the hiring screen",
    hrAHome.status === 200 && hrAHtml.includes("Nexora Labs"),
    `status ${hrAHome.status}`,
  );

  // 5. Company B recruiter: valid session, different organization.
  const hrB = await login("hr@zephyrsystems.example");
  const hrBDoc = await get(`/api/documents/${DOC_ID}`, hrB.cookie);
  record(
    "Company B recruiter is denied the letter (403)",
    hrBDoc.status === 403,
    `status ${hrBDoc.status}`,
  );

  const hrBHome = await get("/hr", hrB.cookie);
  const hrBHtml = await hrBHome.text();
  record(
    "Company B sees only its own organization",
    hrBHome.status === 200 &&
      hrBHtml.includes("Zephyr Systems") &&
      !hrBHtml.includes("OT-001-v1.pdf"),
    `status ${hrBHome.status}`,
  );

  // 6. Admin and coordinator land on their own screens.
  const admin = await login("admin@offertrust.demo");
  const adminHome = await get("/admin", admin.cookie);
  record(
    "Admin reaches the organization registry",
    adminHome.status === 200 && (await adminHome.text()).includes("Organization registry"),
    `status ${adminHome.status}`,
  );

  const adminDoc = await get(`/api/documents/${DOC_ID}`, admin.cookie);
  record(
    "Admin cannot read a candidate letter by default (403)",
    adminDoc.status === 403,
    `status ${adminDoc.status}`,
  );

  const coord = await login("coordinator@offertrust.demo");
  const coordHome = await get("/coordinator", coord.cookie);
  record(
    "Coordinator reaches the placement overview",
    coordHome.status === 200 &&
      (await coordHome.text()).includes("Placement overview"),
    `status ${coordHome.status}`,
  );

  // 7. Role separation: candidate cannot open the HR workspace.
  const crossRole = await get("/hr", aisha.cookie);
  record(
    "Candidate is redirected away from /hr",
    crossRole.status === 307 &&
      (crossRole.headers.get("location") ?? "").endsWith("/app"),
    `status ${crossRole.status} -> ${crossRole.headers.get("location")}`,
  );

  // 8. Sign out revokes the session server-side.
  const signOut = await fetch(BASE + "/api/auth/sign-out", {
    method: "POST",
    redirect: "manual",
    headers: { cookie: aisha.cookie },
  });
  const afterSignOut = await get(`/api/documents/${DOC_ID}`, aisha.cookie);
  record(
    "sign out revokes the session (401 on reuse)",
    signOut.status === 303 && afterSignOut.status === 401,
    `sign-out ${signOut.status}, reused cookie ${afterSignOut.status}`,
  );

  // 9. A made-up document id does not leak existence.
  const missing = await get("/api/documents/does-not-exist", hrA.cookie);
  record(
    "unknown document id returns 404",
    missing.status === 404,
    `status ${missing.status}`,
  );

  const failures = results.filter((result) => !result.passed);

  console.log(`\nOfferTrust Phase 1 checks against ${BASE}\n`);
  for (const result of results) {
    console.log(
      `${result.passed ? "PASS" : "FAIL"}  ${result.name.padEnd(52)} ${result.detail}`,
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
