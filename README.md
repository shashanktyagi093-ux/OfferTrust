# OfferTrust

A transparent, verified recruitment offer portal. Candidates keep their offer letters private, issuing companies publish authoritative immutable records, and second recruiters see only the verified fields a candidate explicitly releases.

Built for the **Codex Monarch Community / PromptWars 2026** hackathon.
All seeded accounts, organizations, and downloadable sample letters are fictional demo data.

> **Status: Phases 1–7 complete and verified (75/75 automated checks passing).**
> Interactive walkthrough, downloadable sample PDFs, side-by-side evidence inspector,
> optional Gemini AI extraction/explanation, **Revised Offer Timeline**, selective
> consent sharing, **HMAC-SHA256 signed verification receipts (`/verify`)**,
> **Fixed vs. Variable offer comparator**, package benchmarks, and fraud reporting +
> blacklist appeals are live.

---

## Quick Start

```bash
npm install
npm run dev          # http://localhost:3000
```

Open **`http://localhost:3000/demo`** for the **60-second judge walkthrough** and 4 downloadable sample PDFs (`OT-001-v1.pdf`, `OT-001-altered.pdf`, `OT-001-v2.pdf`, `OT-001-missing-annexure.pdf`).

### Verification & Utility Commands

```bash
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint check
npm run build        # Production build (31 routes)
npm run check:all    # Spins up isolated production server & runs all 73 checks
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
| **Candidate Portal** | Sign up/in, private PDF upload, track `OFFERED` / `ACCEPTED` (pinned to version) / `DECLINED` / `WITHDRAWN` / `JOINED`, notifications, selective field sharing, Fixed vs. Variable offer comparator | `/app`, `/app/offers/[id]`, `lib/submissions.ts`, `lib/consent.ts`, `components/offer-comparator.tsx` |
| **HR & Company Portal** | Admin-gated org approval, publish immutable official `v1`/`v2` offers, side-by-side verification inspector, request & view consent-shared offers | `/hr`, `/hr/offers/[id]`, `lib/offers.ts`, `lib/verification.ts` |
| **Offer Verification System** | Structured PDF extraction with page & verbatim source evidence, historical version matching (`Matches v1 · Superseded`), SHA-256 duplicate detection, `"Explain this discrepancy"`, HMAC-SHA256 signed receipts | `lib/extractor.ts`, `lib/gemini-extractor.ts`, `lib/gemini-explainer.ts`, `lib/receipts.ts`, `/verify` |
| **Transparency Dashboard** | Aggregate compensation benchmarks (`Min / Avg / Max`), lifecycle distribution, verification health, `MIN_GROUP_SIZE = 2` privacy suppression | `/transparency`, `/coordinator`, `lib/transparency.ts` |
| **Blacklist & Fraud Reporting** | Private fraud reports, admin investigation queue with mandatory written reasons, active/lifted blacklist registry, appeals & resolution | `/app` (report/appeal), `/admin` (investigate/blacklist), `lib/fraud.ts` |
| **Tamper-Evident Audit** | SQLite append-only version triggers + SHA-256 hash-chained `audit_events` with live verification endpoint & UI | `lib/audit.ts`, `/api/audit/verify`, `components/audit-chain-verifier.tsx` |

---

## 60-Second Judge Walkthrough (`/demo`)

1. **Publish official offer (`/hr`)**: Sign in as **Priya Menon** → publish pre-filled `OT-001 v1` (₹10,00,000 fixed + ₹2,00,000 variable = ₹12,00,000 CTC, joining `2027-02-01`).
2. **Upload authentic & tampered PDFs (`/app`)**: Download the sample PDFs from `/demo#sample-letters`. Sign in as **Aisha Rahman** → upload `OT-001-v1.pdf` and `OT-001-altered.pdf` (claims ₹12,00,000 fixed / ₹0 variable while keeping headline CTC ₹12,00,000).
3. **Inspect AI evidence & discrepancy (`/hr`)**: As Priya, open the **Candidate verification queue** → see `2 mismatches · 0 missing · issuer review needed`, click **View source** to jump to the verbatim PDF clause, click **Explain this discrepancy**, and record **Reject** with reason.
4. **Revised Offer Timeline (`/hr/offers/[id]` → `/app/offers/[id]`)**: Publish `v2` moving joining date to `2027-02-15`. Re-uploading `OT-001-v1.pdf` now shows **`Matches v1 · Superseded by v2`** instead of flagging a false error.
5. **Consent-gated sharing & revocation (`/app/offers/[id]` → `/hr`)**: Share only `Issuing company` + `Total CTC` with **Zephyr Systems** (previewing exact recipient fields first). Verify **Daniel Vaz** sees only those fields (never fixed/variable pay or the PDF). Revoke access and refresh Daniel's screen to see the revoked state.
6. **Fraud report, blacklist & appeal (`/app` → `/admin`)**: File a fraud report as Aisha, confirm & blacklist as **Mira Kapoor**, submit an appeal, and resolve it (`LIFT_BLACKLIST`).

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

Run on `2026-11-29` via `npm run check:all` against an isolated production Next.js server (`var/checks/latest-results.json`, `provider: local-pdf-parser`):

### Automated Test Suites (75/75 Passed)

| Suite | Scope | Passed | Duration |
|---|---|---|---|
| `phase1-check.mjs` | Auth, role routing, private PDF boundary (`200`/`401`/`403`/`404`) | **17 / 17** | 1,262 ms |
| `phase2-check.mjs` | Org approval, immutable `v1` issuance, triggers, paise math | **19 / 19** | 797 ms |
| `phase3-check.mjs` | PDF magic-byte validation, status lifecycle, `accepted_version_id`, notifications | **13 / 13** | 609 ms |
| `phase4-5-check.mjs` | Clause extraction, duplicate detection, tampered fixed-pay discrepancy, `v2` timeline | **6 / 6** | 933 ms |
| `phase6-check.mjs` | Access requests, field-level server projection, revocation, `< 2` suppression | **5 / 5** | 412 ms |
| `phase7-check.mjs` | Private fraud reporting, admin blacklist, appeal & blacklist lift | **5 / 5** | 390 ms |
| `privacy-check.mjs` | All 8 edge cases, demo samples, discrepancy explainer, `/api/audit/verify`, `/verify` signed receipt & comparator | **10 / 10** | — |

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
