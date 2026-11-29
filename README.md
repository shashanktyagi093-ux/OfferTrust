# OfferTrust

A transparent, verified recruitment offer portal. Candidates keep their offer letters private, issuing companies publish authoritative immutable records, and second recruiters see only the verified fields a candidate explicitly releases.

Built for the **Codex Monarch Community / PromptWars 2026** hackathon.
All seeded accounts, organizations, and downloadable sample letters are fictional demo data.

> **Status: Phases 1–7 & PromptWars 2026 Audit complete and verified (80/80 automated checks passing).**
> Includes **Quick Demo Access (Judges)** 1-click sign-in, **`/demo` Full Campus Scenario populator**,
> PDF & PNG/JPEG/WebP image upload extraction, exact SHA-256 + semantic duplicate detection,
> side-by-side evidence inspector, optional Gemini AI extraction & `"Explain this discrepancy"`,
> **Revised Offer Timeline**, `existence_only` & field-level **Consent Manager** with
> `/api/hr/cross-check`, **HMAC-SHA256 verification receipts (`/verify`)**, Fixed vs. Variable
> offer comparator & `/transparency` benchmarks, Coordinator macro-analytics, and active
> blacklist enforcement (`ORG_BLACKLISTED`) with appeals.

---

## Quick Start

```bash
npm install
npm run dev          # http://localhost:3000
```

Open **`http://localhost:3000`** for **1-click Judge Demo Access**, or **`http://localhost:3000/demo`** to **Load Full Campus Demo Scenario** and download the 4 sample PDFs (`OT-001-v1.pdf`, `OT-001-altered.pdf`, `OT-001-v2.pdf`, `OT-001-missing-annexure.pdf`).

### Verification & Utility Commands

```bash
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint check
npm run build        # Production build
npm run check:all    # Spins up isolated production server & runs all 80 checks
npm run db:reset     # Wipe var/ and reseed on next request
```

**Requirements:** Node 22.5+ (`node:sqlite` built-in). Verified on Node 26.12.
Works out of the box with zero external services; optional `GEMINI_API_KEY` enables Gemini document extraction and discrepancy explanation.

---

## Demo Accounts (Password: `demo1234`)

Self-registration (`Create account`) is also available on `/sign-in` for Candidate and Hiring team roles.

| Role | Name | Email | Workspace |
|---|---|---|---|
| Candidate A | Aisha Rahman | `aisha@demo.offertrust` | `/app` — holds `OT-001` |
| Candidate B | Rohan Mehta | `rohan@demo.offertrust` | `/app` — privacy & wrong-recipient tests |
| Company A HR | Priya Menon | `hr@nexoralabs.example` | `/hr` — Nexora Labs (approved issuer) |
| Company B Recruiter | Daniel Vaz | `hr@zephyrsystems.example` | `/hr` — Zephyr Systems (read-only) |
| Platform Admin | Mira Kapoor | `admin@offertrust.demo` | `/admin` — orgs, fraud & blacklist |
| Placement Coordinator | Dev Sharma | `coordinator@offertrust.demo` | `/coordinator` — aggregates |

---

## Requirement-to-Demo Mapping

| Challenge Module | Implemented Capability | Route / Module |
|---|---|---|
| **Candidate Portal** | Sign up/in, private PDF & image (`PNG`/`JPEG`/`WebP`) upload, lifecycle tracking (`OFFERED` / `ACCEPTED` / `DECLINED` / `WITHDRAWN` / `JOINED`), notifications, selective + `existence_only` consent sharing with live recipient preview, Fixed vs. Variable offer comparator | `/app`, `/app/offers/[id]`, `lib/submissions.ts`, `lib/consent.ts`, `components/offer-comparator.tsx` |
| **HR & Company Portal** | Admin-gated `Verified Employer` status, publish immutable official `v1`/`v2` offers (blocked if blacklisted), side-by-side evidence inspector, cross-offer verification lookup (`/api/hr/cross-check`), consent-shared offer view | `/hr`, `/hr/offers/[id]`, `/api/hr/cross-check`, `components/cross-offer-checker.tsx` |
| **Offer Verification & Duplicate Engine** | Structured PDF/image extraction with page & verbatim source evidence, historical matching (`Matches v1 · Superseded`), exact SHA-256 + `SEMANTIC_MATCH` duplicate detection, `"Explain this discrepancy"`, HMAC-SHA256 signed receipts | `lib/extractor.ts`, `lib/gemini-extractor.ts`, `lib/gemini-explainer.ts`, `lib/receipts.ts`, `/verify` |
| **Transparency & Macro-Analytics** | Aggregate compensation benchmarks (`Min / Avg / Max` + Fixed vs. Variable averages), lifecycle distribution, turnaround & fraud catch rates, strict `MIN_GROUP_SIZE = 2` PII-free suppression | `/transparency`, `/coordinator`, `lib/transparency.ts` |
| **Blacklist, Fraud Reporting & Appeals** | Candidate/HR/Coordinator fraud reporting, admin investigation queue, active blacklist banner + automatic `ORG_BLACKLISTED` issuance lock, appeals & resolution | `/app`, `/hr`, `/coordinator`, `/admin`, `components/blacklist-banner.tsx`, `lib/fraud.ts` |
| **DB Hardening & Tamper-Evident Audit** | SQLite schema indexes, append-only triggers on `offer_versions` and `audit_events`, SHA-256 hash chain with live verification | `lib/migrations.ts`, `lib/audit.ts`, `/api/audit/verify`, `components/audit-chain-verifier.tsx` |

---

## 90-Second Judge Walkthrough (`/demo`)

1. **Instant Scenario Setup (`/demo`)**: Click **`Load Full Campus Demo Scenario →`** (`POST /api/demo/populate`), then use the **1-click sign-in** buttons there (or on `/` under **Quick Demo Access (Judges)**) to switch perspectives instantly (`demo1234`).
2. **Candidate Portal (`Aisha · /app`)**: Inspect `OT-001` (`₹10L` fixed + `₹2L` variable = `₹12L`), check the **Fixed vs. Variable pay comparator**, and upload a PDF or PNG scan (duplicate uploads trigger exact SHA-256 or `SEMANTIC_MATCH` warnings).
3. **Company A HR (`Priya · /hr`)**: Inspect Aisha's `OT-001-altered.pdf` upload (`Fixed pay` mismatch + verbatim clause links + **`Explain this discrepancy`**), view `OT-001` revision timeline (`v1` → `v2`), and reject tampered submissions with a mandatory written reason.
4. **Granular Consent & Cross-Offer Check (`Aisha` → `Daniel · /hr`)**: Grant **Zephyr Systems** `existence_only` or selected fields on `/app/offers/[id]` (verifying the live **Recipient preview** and HMAC **`/verify`** receipt), then run **Cross-offer check** (`/api/hr/cross-check`) as **Daniel**. Revoke access and refresh Daniel's `/hr` view to confirm immediate revocation.
5. **Transparency, Macro-Analytics & Blacklist Enforcement (`/transparency`, `/coordinator`, `/admin`)**: Inspect Fixed/Variable benchmarks + `< 2` suppression on `/transparency`, placement & fraud catch rates on `/coordinator`, and file/confirm/appeal a blacklist case (confirming `ORG_BLACKLISTED` blocks HR revisions until Admin resolves the appeal with `LIFT_BLACKLIST`).

---

## AI Implementation & Safety Boundaries

- **Structured Extraction (`lib/extractor.ts` + `lib/gemini-extractor.ts`)**:
  - When `GEMINI_API_KEY` is configured, PDF bytes are sent to Gemini (`GEMINI_MODEL`, default `gemini-4-hydrogen`) with a strict JSON schema requiring `value`, `page`, and verbatim `excerpt`.
  - Every Gemini quote is verified against the PDF's extracted page text (`validateGeminiFields()`). Unmatched quotes are dropped (`null`), and scanned pages without a text layer trigger a `visual-review` warning.
  - When `GEMINI_API_KEY` is unset or a provider request fails/times out (25s timeout), OfferTrust cleanly preserves the upload and runs `local-pdf-parser` (`MANUAL_REVIEW` when fallback occurs) so submissions never vanish.
- **Discrepancy Explanation (`lib/gemini-explainer.ts` + `/api/hr/submissions/[id]/explain`)**:
  - Generates a concise 1–2 sentence explanation grounded strictly in verified comparison facts and verbatim source passages (uses Gemini if configured, or `local-evidence-summary` deterministically).
- **Non-delegation invariant**: Neither AI extraction nor candidate acceptance ever marks a document `VERIFIED`. Only an authenticated HR/Admin member of the issuing approved organization can record a verification decision.

---

## Edge Cases & Measured Evaluation Results

Run on `2026-11-29` via `npm run check:all` against an isolated production Next.js server (`var/checks/run-jqLhq8/results.json`, `provider: local-pdf-parser`):

### Automated Test Suites (80/80 Passed)

| Suite | Scope | Passed | Duration |
|---|---|---|---|
| `phase1-check.mjs` | Auth, role routing, private PDF boundary (`200`/`401`/`403`/`404`) | **17 / 17** | 1,559 ms |
| `phase2-check.mjs` | Org approval, immutable `v1` issuance, triggers, paise math | **19 / 19** | 862 ms |
| `phase3-check.mjs` | PDF magic-byte validation, status lifecycle, `accepted_version_id`, notifications | **13 / 13** | 721 ms |
| `phase4-5-check.mjs` | Clause extraction, duplicate detection, tampered fixed-pay discrepancy, `v2` timeline | **6 / 6** | 1,200 ms |
| `phase6-check.mjs` | Access requests, field-level server projection, revocation, `< 2` suppression | **5 / 5** | 565 ms |
| `phase7-check.mjs` | Private fraud reporting, admin blacklist, appeal & blacklist lift | **5 / 5** | 400 ms |
| `privacy-check.mjs` | Edge cases, PNG fallback, `SEMANTIC_MATCH`, `/api/hr/cross-check`, `ORG_BLACKLISTED` block + lift, `/api/demo/populate`, `/verify` receipt & comparator | **15 / 15** | 1,678 ms |

### Extraction Accuracy & Latency (9-Sample Evaluation Set)

| Sample Case | Status | Extraction Latency | Outcome Observed |
|---|---|---|---|
| Authentic `OT-001 v1` (`aisha-copy.pdf`) | `EXTRACTED` (10/10 fields) | 11 ms | 0 mismatches against `v1` |
| Identical duplicate (`OT-001-duplicate.pdf`) | `EXTRACTED` (10/10 fields) | 3 ms | `is_duplicate = 1` flagged |
| Altered split (`OT-001-edited.pdf`, ₹12L fixed) | `EXTRACTED` (10/10 fields) | 1 ms | Fixed & Variable mismatch flagged with `[p.1]` excerpt |
| Missing annexure (`OT-001-missing-annexure.pdf`) | `EXTRACTED` (7/7 present; 3 salary `null`) | 1 ms | Salary stays unknown (`null`); manual review required |
| Scanned / image-only PDF (`scanned-blank.pdf`) | `MANUAL_REVIEW` (0 text tokens) | 1 ms | Upload retained; routed to manual review |
| Genuine `v1` uploaded after `v2` (`OT-001-v1-after-v2.pdf`) | `EXTRACTED` (10/10 fields) | 1 ms | Recognized as **`Matches v1 · Superseded by v2`** |
| Wrong candidate (`wrong-candidate-upload.pdf` by Rohan) | `EXTRACTED` (10/10 fields) | 1 ms | **`Recipient account`** mismatch flagged |
| Altered sample explainer (`OT-001-altered-sample.pdf`) | `EXTRACTED` (10/10 fields) | 1 ms | Grounded split explanation + 3 source passages (`200`) |

**Measured accuracy across the 9-sample local evaluation:** 0 incorrect field values; missing salary annexure and blank scanned PDFs safely produce `null` / `MANUAL_REVIEW` rather than guessed figures.

---

## AI-Assisted Development Note

Built iteratively with coding-agent assistance (OpenCode / Antigravity) while keeping strict human-verified invariants:
- Server-side authorization (`requireUser()`, ownership & org-membership checks) verified via HTTP status tests (`401`/`403`/`404`).
- SQLite append-only triggers (`offer_versions_immutable_update` / `delete`) and SHA-256 audit chain verified directly against SQLite.
- React `"use client"` boundary isolation and production Turbopack build (`npm run build`) verified with zero errors or warnings.

---

## Deployment & Persistence Notes

- **Database & Private Storage**: `var/offertrust.db` (SQLite WAL mode) and `var/storage/` (uploaded PDFs) require a **persistent disk** (e.g., **Render**, **Railway**, or **Fly.io** running `npm run build && npm run start`).
- **Environment variables** (`.env.example`):
  - `SESSION_SECRET` — optional local secret
  - `APP_URL` — public base URL (default `http://localhost:3000`)
  - `OFFERTRUST_DATA_DIR` — optional custom persistent directory (e.g., `/data/offertrust`)
  - `GEMINI_API_KEY` & `GEMINI_MODEL` — optional Gemini API credentials for live multimodal extraction and discrepancy explanations.
