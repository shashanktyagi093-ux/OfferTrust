import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import path from "node:path";
import net from "node:net";

const root = process.cwd();
mkdirSync(path.join(root, "var", "checks"), { recursive: true });
const dataDir = mkdtempSync(path.join(root, "var", "checks", "run-"));
const probe = net.createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  OFFERTRUST_DATA_DIR: dataDir,
  BASE_URL: base,
  GEMINI_API_KEY: "",
  NODE_ENV: "production",
};
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"], {
  cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (chunk) => { serverLog += chunk.toString(); });
server.stderr.on("data", (chunk) => { serverLog += chunk.toString(); });
server.on("error", (error) => { serverLog += error.message; });
const report = { createdAt: new Date().toISOString(), provider: "local-pdf-parser", dataDir, suites: [] };

async function runSuite(file) {
  const started = performance.now();
  const child = spawn(process.execPath, [`scripts/${file}`], {
    cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => { output += chunk.toString(); process.stdout.write(chunk); });
  }
  const [code] = await once(child, "exit");
  const counts = [...output.matchAll(/(\d+)\/(\d+) passed/g)].at(-1);
  report.suites.push({
    file, exitCode: code, durationMs: Math.round(performance.now() - started),
    passed: counts ? Number(counts[1]) : null, total: counts ? Number(counts[2]) : null,
  });
  if (code !== 0) throw new Error(`${file} failed`);
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null) throw new Error(serverLog);
    try {
      const response = await fetch(base, { redirect: "manual", signal: AbortSignal.timeout(2000) });
      if (response.status < 500) { ready = true; break; }
    } catch { /* Wait for the isolated server to start. */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error("Test server did not start. Run npm run build first.\n" + serverLog);
  for (const file of ["phase1-check.mjs", "phase2-check.mjs", "phase3-check.mjs", "phase4-5-check.mjs", "phase6-check.mjs", "phase7-check.mjs", "privacy-check.mjs"]) {
    await runSuite(file);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  writeFileSync(path.join(dataDir, "results.json"), JSON.stringify(report, null, 2) + "\n");
  writeFileSync(path.join(root, "var", "checks", "latest-results.json"), JSON.stringify(report, null, 2) + "\n");
  server.kill();
  console.log(`Check results saved to ${path.join(dataDir, "results.json")}`);
}
