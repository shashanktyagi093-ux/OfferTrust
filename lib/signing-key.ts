import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { DATA_DIR } from "./paths";

/**
 * Returns a consistent HMAC signing key across requests and verification receipts.
 * Uses SESSION_SECRET when set; derives a deployment-scoped deterministic key on Vercel
 * so separate serverless functions share the same verification key; locally persists
 * a random secret inside DATA_DIR.
 */
export function getSigningKey(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;

  if (process.env.VERCEL) {
    const vercelSeed =
      process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      process.env.VERCEL_GIT_REPO_ID ||
      "offertrust-vercel-demo-signing-key-v1";
    return createHash("sha256")
      .update(`offertrust-hmac-v1:${vercelSeed}`)
      .digest("hex");
  }

  const keyFile = path.join(DATA_DIR, ".receipt-key");
  if (existsSync(keyFile)) {
    const existing = readFileSync(keyFile, "utf8").trim();
    if (existing.length >= 32) return existing;
  }

  mkdirSync(DATA_DIR, { recursive: true });
  const generated = randomBytes(32).toString("hex");
  writeFileSync(keyFile, generated, { mode: 0o600 });
  return generated;
}
