# OfferTrust

**A transparent, tamper-evident campus & lateral recruitment verification platform.**

Candidates keep their offer letters **100% private**, verified companies publish **immutable authoritative records**, and second recruiters see **only the exact verified fields** a candidate explicitly consents to share — backed by evidence-grounded AI verification, duplicate & fraud detection, and privacy-preserving compensation analytics.

Built for **Codex Monarch Community / PromptWars 2026** (all demo accounts, organizations, and sample offer letters are fictional).

> **Verified Status — 80 / 80 Automated Checks Passing (`2026-11-29`)**  
> **Quick Start:** `npm install && npm run dev` → Open [`http://localhost:3000`](http://localhost:3000) for **1-Click Judge Demo Access** or [`http://localhost:3000/demo`](http://localhost:3000/demo) to **Load Full Campus Demo Scenario**.

---

## Navigation

- [1. Why OfferTrust Exists](#1-why-offertrust-exists)
- [2. Quick Start & 90-Second Judge Walkthrough](#2-quick-start--90-second-judge-walkthrough)
- [3. System Architecture & Trust Boundaries](#3-system-architecture--trust-boundaries)
- [4. Feature Deep-Dive (Simple Technical Guide)](#4-feature-deep-dive-simple-technical-guide)
  - [4.1 Candidate Portal & Private File Vault](#41-candidate-portal--private-file-vault)
  - [4.2 AI Document Extraction, Duplicate Engine & Evidence Inspector](#42-ai-document-extraction-duplicate-engine--evidence-inspector)
  - [4.3 HR & Verified Employer Portal](#43-hr--verified-employer-portal)
  - [4.4 Granular Consent Manager, Cross-Offer Check & Signed Receipts](#44-granular-consent-manager-cross-offer-check--signed-receipts)
  - [4.5 Transparency Dashboard & Coordinator Macro-Analytics](#45-transparency-dashboard--coordinator-macro-analytics)
  - [4.6 Fraud Reporting, Active Blacklist Lock & Appeals Workflow](#46-fraud-reporting-active-blacklist-lock--appeals-workflow)
  - [4.7 Database Schema, Append-Only Triggers & Audit Hash Chain](#47-database-schema-append-only-triggers--audit-hash-chain)
- [5. Interactive Project Explorer & API Map](#5-interactive-project-explorer--api-map)
- [6. Measured Test & Accuracy Results (80/80 Passed)](#6-measured-test--accuracy-results-8080-passed)
- [7. Deployment & Environment Configuration](#7-deployment--environment-configuration)

---

## 1. Why OfferTrust Exists

In campus and off-campus hiring, **offer verification relies on sending raw PDFs over email or WhatsApp**:

| Problem Today | How OfferTrust Solves It |
|---|---|
| **Tampered Salary Splits:** A candidate edits an offer PDF from ₹10L fixed + ₹2L variable to ₹12L fixed (keeping ₹12L headline CTC intact). | **Issuer Record + AI Evidence Inspector:** Compares uploaded PDFs field-by-field against the HR-published immutable record and highlights `[p.1]` source clauses + discrepancy explanations. |
| **Over-Sharing Private Letters:** Company B demands the full Company A offer PDF just to verify a competing offer exists. | **Consent-Gated Cross-Offer Check:** Candidate grants field-level consent (even **`existence_only`** — *"holds a verified offer, details hidden"*), verifiable via `/api/hr/cross-check` or signed **`/verify`** receipts, revocable in 1 click. |
| **Opaque & Unfair Pay Benchmarks:** Placement portals either hide pay stats or accidentally leak individual students' salaries. | **Privacy-Preserving Transparency (`/transparency`):** Shows company & role CTC ranges + **Fixed vs. Variable averages**, automatically suppressing any bucket with **`< 2` offers (`MIN_GROUP_SIZE = 2`)**. |
| **No Consequence for Fake Recruiters:** Scammers demand upfront fees using forged company letters. | **Investigation + Active Blacklist (`ORG_BLACKLISTED`):** Candidates, HR, and Coordinators file private fraud reports; Admins confirm blacklists that lock offer issuance until an appeal is reviewed and lifted. |

---

## 2. Quick Start & 90-Second Judge Walkthrough

### Run Locally in 2 Commands

```bash
npm install
npm run dev
```

Open **`http://localhost:3000`** (zero external API keys or Docker required; SQLite initializes and seeds automatically on first request using Node's built-in `node:sqlite`).

### Verification Commands

```bash
npm run typecheck    # Strict TypeScript check (tsc --noEmit)
npm run lint         # ESLint static verification
npm run build        # Production Next.js Turbopack build
npm run check:all    # Boots an isolated production server & runs all 80 end-to-end checks
npm run db:reset     # Resets local var/ SQLite database and re-seeds cleanly
```

### Demo Accounts (Password: `demo1234`)

Use the **Quick Demo Access (Judges)** buttons on **`/`** or **`/demo`** to switch roles in 1 click (or register a new account at `/sign-in`):

| Role | Name | Email | Workspace | Purpose in Demo |
|---|---|---|---|---|
| **Candidate A** | Aisha Rahman | `aisha@demo.offertrust` | `/app` | Holds `OT-001`, uploads authentic/altered letters, manages consent |
| **Candidate B** | Rohan Mehta | `rohan@demo.offertrust` | `/app` | Privacy boundary & wrong-recipient test account (`OT-002`) |
| **Company A HR** | Priya Menon | `hr@nexoralabs.example` | `/hr` | Verified Employer (**Nexora Labs**) — publishes `OT-001` & reviews uploads |
| **Company B HR** | Daniel Vaz | `hr@zephyrsystems.example` | `/hr` | **Zephyr Systems** — runs cross-offer checks & sees only consented fields |
| **Coordinator** | Dev Sharma | `coordinator@offertrust.demo` | `/coordinator` | Placement cell macro-analytics, fraud catch rates & integrity reporting |
| **Platform Admin** | Mira Kapoor | `admin@offertrust.demo` | `/admin` | Approves pending companies (**Fintrail**), investigates fraud & appeals |

### 90-Second Judge Walkthrough

1. **Populate Everything in 1 Click (`/demo`)**: Open `http://localhost:3000/demo` and click **`Load Full Campus Demo Scenario →`** (`POST /api/demo/populate`). This approves `Fintrail`, publishes `OT-001` (`v1` & `v2`), publishes `OT-002` + `OT-003` for live transparency cohorts, uploads original + altered PDFs, creates a Zephyr access request, and files a sample fraud case.
2. **Candidate Workspace (`Aisha · /app`)**: Inspect the **Fixed vs. Variable Pay Comparator**, upload another sample PDF or PNG scan (duplicate uploads trigger `EXACT_FILE_HASH` or `SEMANTIC_MATCH` alerts), and open `OT-001` to inspect revisions and notifications.
3. **HR Verification & AI Evidence (`Priya · /hr`)**: Inspect Aisha's `OT-001-altered.pdf` submission. Notice the side-by-side comparison (`Fixed pay: ₹12,00,000 claimed vs. ₹10,00,000 official`), click **`View source`** to inspect verbatim PDF excerpts, click **`Explain this discrepancy`**, and reject with a written reason.
4. **Granular Consent, Cross-Check & Receipts (`Aisha` → `Daniel · /hr` → `/verify`)**: On `/app/offers/[id]`, select **Zephyr Systems** + **`existence_only`** (or `Issuing company` + `Total CTC`), preview the **Exact Recipient Response**, grant consent, open the **Signed Verification Receipt (`/verify`)**, run **Cross-offer check** as Daniel (`/hr`), then **Revoke** and refresh Daniel's view to prove immediate revocation.
5. **Transparency, Macro-Analytics & Blacklist Enforcement (`/transparency`, `/coordinator`, `/admin`)**: Inspect Fixed vs. Variable benchmarks (`Nexora Labs · Software Engineer (SDE-1)`) alongside `< 2 offers` suppression (`Product Analyst`), review placement & fraud catch metrics on `/coordinator`, and trace an organization blacklist (`ORG_BLACKLISTED`) + appeal lift in `/admin`.

---

## 3. System Architecture & Trust Boundaries

OfferTrust enforces a **server-side zero-trust boundary**: browsers never read files from `public/` or query SQLite directly. Every request passes through Next.js App Router server routes and role checks.

```mermaid
flowchart TB
    subgraph Client["Browser Workspaces (Next.js App Router + React 19)"]
        CAN["Candidate Portal (/app)"]
        HR["Employer & Recruiter Portal (/hr)"]
        COORD["Placement Coordinator (/coordinator)"]
        ADMIN["Platform Admin (/admin)"]
        TRANS["Transparency Analytics (/transparency)"]
        VERIFY["Public Receipt Verifier (/verify)"]
    end

    subgraph Server["Server Layer (Strict Role & Session Enforcement)"]
        AUTH["Auth & Session Guard (scrypt + HTTP-only Cookie)"]
        FILES["Private Document Vault (/api/documents/[id] - 200/401/403/404)"]
        EXTRACT["Extraction & Duplicate Engine (PDF + PNG/JPEG/WebP + SHA-256)"]
        COMPARE["Version Comparator & AI Discrepancy Explainer"]
        CONSENT["Granular Consent Projection & HMAC-SHA256 Receipts"]
        FRAUD["Blacklist & Issuance Lock Engine"]
        ANALYTICS["K-Anonymity Benchmarks (MIN_GROUP_SIZE = 2)"]
    end

    subgraph Storage["Local Persistence (Zero External Dependencies)"]
        DB[("SQLite DB (node:sqlite WAL + Immutable Triggers)")]
        DISK[("Private Storage Directory (var/storage/ outside web root)")]
        AI["Optional Gemini API (Falls back cleanly to Local Rules)"]
    end

    CAN & HR & COORD & ADMIN & TRANS --> AUTH
    VERIFY --> CONSENT
    AUTH --> FILES & EXTRACT & COMPARE & CONSENT & FRAUD & ANALYTICS
    EXTRACT --> AI
    COMPARE --> AI
    FILES --> DISK
    EXTRACT & COMPARE & CONSENT & FRAUD & ANALYTICS --> DB
```

---

## 4. Feature Deep-Dive (Simple Technical Guide)

### 4.1 Candidate Portal & Private File Vault

* **What it does:** Candidates sign up or log in, hold official company offers alongside their own uploaded letters, track offer decisions, compare compensation splits, and view real-time notifications.
* **How it works technically:**
  * **Password & Session Security ([lib/password.ts](file:///e:/OfferTrust/lib/password.ts), [lib/auth.ts](file:///e:/OfferTrust/lib/auth.ts)):** Passwords are salted (`16` random bytes) and hashed using `crypto.scryptSync` (`64`-byte key), verified via constant-time `timingSafeEqual`. Sessions store a SHA-256 token hash in SQLite (`sessions`) paired with an `httpOnly`, `sameSite: "lax"` cookie (`ot_session`).
  * **Private File Storage ([lib/documents.ts](file:///e:/OfferTrust/lib/documents.ts), [app/api/documents/[id]/route.ts](file:///e:/OfferTrust/app/api/documents/[id]/route.ts)):** Uploaded files are written to `var/storage/` (never inside `public/`) and served only through `/api/documents/[id]` with `Cache-Control: private, no-store`. Signed-out requests get `401`; non-owners get `403`; admins cannot peek at candidate letters (`403`).
  * **Upload Magic-Byte Validation ([lib/submissions.ts](file:///e:/OfferTrust/lib/submissions.ts)):** Instead of trusting file extensions, the server reads the raw file header bytes (`%PDF-` for PDFs, `89 50 4E 47` for PNG, `FF D8 FF` for JPEG, `RIFF....WEBP` for WebP) with a `10 MB` cap.
  * **Fixed vs. Variable Comparator ([components/offer-comparator.tsx](file:///e:/OfferTrust/components/offer-comparator.tsx)):** Breaks down guaranteed fixed pay vs. performance variable/bonus shares across the candidate's offers and compares against anonymized role averages.

```mermaid
stateDiagram-v2
    [*] --> OFFERED : HR publishes immutable v1
    OFFERED --> ACCEPTED : Candidate accepts specific version_no
    OFFERED --> DECLINED : Candidate declines offer
    OFFERED --> WITHDRAWN : HR withdraws offer
    ACCEPTED --> JOINED : Issuing HR confirms onboarding
    ACCEPTED --> WITHDRAWN : HR withdraws prior to joining
    note right of ACCEPTED
      Accepting an offer pins accepted_version_id
      and NEVER bypasses PDF verification
    end note
```

---

### 4.2 AI Document Extraction, Duplicate Engine & Evidence Inspector

* **What it does:** Automatically extracts structured terms (Company, Reference ID, Role, Fixed Pay, Variable Pay, Joining Bonus, Equity, Total CTC, Joining Date) from uploaded PDFs or images, catches duplicate uploads, compares uploaded terms against **all official versions (`v1`, `v2`, ...)**, and explains mismatches with page citations.
* **How it works technically:**
  * **Zero-Hallucination Extraction Guard ([lib/extractor.ts](file:///e:/OfferTrust/lib/extractor.ts), [lib/gemini-extractor.ts](file:///e:/OfferTrust/lib/gemini-extractor.ts)):**
    * When `GEMINI_API_KEY` is configured, PDF or image bytes are analyzed by Gemini with a strict JSON schema requiring `{ value, page, excerpt }`. Every quote returned by Gemini is checked against the PDF's real text tokens (`validateGeminiFields()`) — unverified quotes are discarded (`null`).
    * If no API key is set (or if a PDF is a blank scan / PNG / JPEG), OfferTrust deterministically runs `local-pdf-parser` or routes scans safely to `MANUAL_REVIEW` (`image-manual-review` / `visual-review`) so submissions never crash or fabricate numbers.
  * **Dual Duplicate Detection ([lib/submissions.ts](file:///e:/OfferTrust/lib/submissions.ts)):**
    1. `EXACT_FILE_HASH`: Exact byte-for-byte match using indexed `documents.sha256`.
    2. `SEMANTIC_MATCH`: Catches re-saved or slightly re-encoded PDFs where SHA-256 differs by matching `(candidate_user_id, lower(claimed_company), lower(claimed_reference || claimed_role_title))`.
  * **Historical Version Matching & Recipient Guard ([lib/verification.ts](file:///e:/OfferTrust/lib/verification.ts), [lib/ai-inspector.ts](file:///e:/OfferTrust/lib/ai-inspector.ts)):**
    * Instead of falsely flagging an authentic older letter (`v1`) after HR publishes an update (`v2`), OfferTrust compares against all published versions and reports **`Matches v1 · Superseded by v2`**.
    * Checks whether the extracted recipient name matches the logged-in candidate account to catch cross-candidate upload attempts.
    * Uses explicit, verifiable findings (`2 mismatches · 0 missing · issuer review needed`) rather than opaque percentage scores.
  * **Grounded Discrepancy Explainer ([lib/gemini-explainer.ts](file:///e:/OfferTrust/lib/gemini-explainer.ts), `/api/hr/submissions/[id]/explain`):** Synthesizes a 1–2 sentence HR summary strictly from verified comparison rows and `[p.N]` excerpts (falling back deterministically to `local-evidence-summary` offline).

```mermaid
flowchart TD
    UP["Candidate Uploads Offer Letter"] --> MAGIC{"Magic-Byte Check"}
    MAGIC -->|"Invalid File"| ERR["Reject: 303 ?error=NOT_A_PDF"]
    MAGIC -->|"PDF / PNG / JPEG / WebP"| DUP{"Dual Duplicate Check"}
    DUP -->|"Same SHA-256"| FLAG1["Flag: EXACT_FILE_HASH"]
    DUP -->|"Same Employer + Ref/Role"| FLAG2["Flag: SEMANTIC_MATCH"]
    DUP -->|"Unique Upload"| EXT
    FLAG1 & FLAG2 --> EXT{"GEMINI_API_KEY Set?"}
    EXT -->|"Yes (PDF/Image)"| GEM["Gemini Extraction + Verbatim Quote Check"]
    EXT -->|"No (PDF with text)"| LOC["Local Deterministic PDF Parser"]
    EXT -->|"No (Image / Blank Scan)"| MAN["Safe Fallback: MANUAL_REVIEW"]
    GEM & LOC & MAN --> VER["Version-Aware Diff Against Official v1..vN"]
    VER --> INSP["HR Evidence Inspector + Explain Discrepancy"]
```

---

### 4.3 HR & Verified Employer Portal

* **What it does:** Approved organizations receive a **`Verified Employer`** badge, publish tamper-proof digital offers (`v1`, `v2`), inspect candidate uploads side-by-side, check competing offers (with consent), and update candidate joining states.
* **How it works technically:**
  * **Integer Paise Arithmetic ([lib/money.ts](file:///e:/OfferTrust/lib/money.ts)):** All salary figures (Fixed, Variable, Joining Bonus, Equity, Total CTC) are stored in SQLite as **integer paise** (`100` paise = `₹1`), avoiding JavaScript floating-point precision drift (`0.1 + 0.2 !== 0.3`).
  * **Cryptographic Version Binding ([lib/offers.ts](file:///e:/OfferTrust/lib/offers.ts)):** Each published version computes a `payload_sha256` hash over its exact financial terms, joining date, role, and attached document SHA-256.
  * **Non-Delegation Invariant:** Neither AI extraction nor candidate acceptance ever sets `verification_status = 'VERIFIED'`. Only an authenticated HR/Admin member of the issuing, approved, non-blacklisted organization can record `VERIFIED` or `REJECTED` (with a mandatory written reason of `>= 10` characters).

---

### 4.4 Granular Consent Manager, Cross-Offer Check & Signed Receipts

* **What it does:** Solves the "Company B wants proof of my Company A offer" problem without leaking private letters or salaries.
* **How it works technically:**
  * **Server-Side Field Projection ([lib/consent.ts](file:///e:/OfferTrust/lib/consent.ts)):** Candidates pick the exact recipient org, expiry (`7`/`30` days), version, and fields from `SHAREABLE_FIELDS`:
    * `existence_only` *(confirms a verified offer is held while withholding all company/salary figures)*
    * `company`, `role_title`, `ctc_total`, `fixed_pay`, `variable_pay`, `joining_date`, `status`
  * **Live Recipient Preview ([components/consent-share-builder.tsx](file:///e:/OfferTrust/components/consent-share-builder.tsx)):** Renders the exact JSON/card fields the external recruiter will receive *before* the candidate clicks Grant.
  * **Cross-Offer Check API ([app/api/hr/cross-check/route.ts](file:///e:/OfferTrust/app/api/hr/cross-check/route.ts), [components/cross-offer-checker.tsx](file:///e:/OfferTrust/components/cross-offer-checker.tsx)):** When Company B searches a candidate's email, `checkCandidateCrossOffer()` reveals **zero** competing offer counts or terms unless an active consent grant exists — otherwise returning `"Consent required"` with a 1-click consent request trigger (`POST /api/hr/access-requests`).
  * **Instant Revocation + HMAC-SHA256 Signed Receipts ([lib/receipts.ts](file:///e:/OfferTrust/lib/receipts.ts), `/verify`):** Candidates can generate a portable verification URL containing an HMAC-SHA256 signature (`grantId`, `offerId`, `versionId`). Any 1-character tamper returns HTTP `400`, and revoking the consent grant immediately returns HTTP `403 Revoked` on `/api/verify`.

```mermaid
sequenceDiagram
    actor HRB as Daniel - Company B HR
    participant API as OfferTrust Server
    actor CAN as Aisha - Candidate
    participant VER as Verify Endpoint

    HRB->>API: GET /api/hr/cross-check?email=aisha@demo.offertrust
    API-->>HRB: hasActiveConsent=false (zero terms or offer count leaked)
    HRB->>API: POST /api/hr/access-requests
    API-->>CAN: In-app Notification + Pending Request Banner
    CAN->>API: Preview Recipient View & Grant ONLY existence_only (or company + ctc_total)
    API-->>CAN: Issues active ConsentGrant + HMAC-SHA256 Receipt Link
    HRB->>API: GET /api/hr/cross-check?email=aisha@demo.offertrust
    API-->>HRB: Returns ONLY approved fields (never PDF or fixed_pay)
    HRB->>VER: Opens /verify?token=...
    VER-->>HRB: 200 HMAC-SHA256 Verified (shows approved fields only)
    CAN->>API: POST /api/app/consent/[id]/revoke
    HRB->>VER: Refreshes /verify or /hr
    VER-->>HRB: 403 Revoked (Company B sees revoked notice immediately)
```

---

### 4.5 Transparency Dashboard & Coordinator Macro-Analytics

* **What it does:** Gives students fair compensation benchmarks across approved employers, and gives Placement Coordinators real-time visibility into campus verification health without compromising student privacy.
* **How it works technically ([lib/transparency.ts](file:///e:/OfferTrust/lib/transparency.ts), [components/transparency-dashboard.tsx](file:///e:/OfferTrust/components/transparency-dashboard.tsx), [app/coordinator/page.tsx](file:///e:/OfferTrust/app/coordinator/page.tsx)):**
  * Groups current official offers (`WHERE org.approval_status = 'APPROVED'`) by `(org.name, role_title)` and calculates `MIN`, `AVG`, `MAX` Total CTC plus **`avg_fixed_ctc`** and **`avg_variable_ctc`**.
  * **K-Anonymity Suppression (`MIN_GROUP_SIZE = 2`):** Any company+role group with fewer than `2` offers has all monetary fields nulled on the server before reaching the client, rendering `"Suppressed (< 2 offers)"`.
  * **Coordinator View (`/coordinator`):** Computes **Turnaround Decided %**, **Fraud Catch Rate %** (`(rejected + duplicates) / totalSubmissions`), and **Active Blacklist / Fraud Report counts** with zero candidate names or emails.

```mermaid
flowchart LR
    OFF["Approved Official Offers"] --> GRP["Group by (Company, Role)"]
    GRP --> CHK{"offer_count >= 2?"}
    CHK -->|"Yes (e.g. Nexora SDE-1: 2 offers)"| SHOW["Show Min/Avg/Max CTC + Fixed Avg + Variable Avg"]
    CHK -->|"No (e.g. Product Analyst: 1 offer)"| HIDE["Server Nulls Salary -> Suppressed (< 2 offers)"]
```

---

### 4.6 Fraud Reporting, Active Blacklist Lock & Appeals Workflow

* **What it does:** Allows Candidates, HR teams, and Placement Coordinators to report suspicious recruiters or tampered letters with evidence, lets Admins enforce platform blacklists that automatically lock offending organizations, and gives flagged entities an audited appeals mechanism.
* **How it works technically ([lib/fraud.ts](file:///e:/OfferTrust/lib/fraud.ts), [lib/offers.ts](file:///e:/OfferTrust/lib/offers.ts), [components/blacklist-banner.tsx](file:///e:/OfferTrust/components/blacklist-banner.tsx)):**
  * Reports stay strictly private between reporter and Admins (`403` for unrelated accounts).
  * When an Admin sets `CONFIRMED_BLACKLISTED`, an `ACTIVE` row is inserted into `blacklist_entries`. Both `issueOffer()` and `publishOfferRevision()` check `blacklist_entries` first and hard-block issuance with **`ORG_BLACKLISTED`**.
  * Affected users see a red **`Active blacklist enforcement`** banner ([BlacklistBanner](file:///e:/OfferTrust/components/blacklist-banner.tsx)) across `/app`, `/hr`, and `/coordinator` containing an inline appeal form (`POST /api/reports/[id]/appeal`). When an Admin chooses `LIFT_BLACKLIST`, `blacklist_entries.status` becomes `LIFTED` and HR issuance resumes cleanly.

```mermaid
stateDiagram-v2
    [*] --> OPEN : Candidate / HR / Coordinator files report
    OPEN --> DISMISSED : Admin dismisses with written reason
    OPEN --> CONFIRMED_BLACKLISTED : Admin confirms fraud (ACTIVE blacklist created)
    CONFIRMED_BLACKLISTED --> APPEALED : Flagged entity / reporter submits appeal
    APPEALED --> APPEAL_RESOLVED : Admin resolves (LIFT_BLACKLIST or UPHOLD)
    note right of CONFIRMED_BLACKLISTED
      issueOffer() & publishOfferRevision()
      hard-block with ORG_BLACKLISTED
    end note
```

---

### 4.7 Database Schema, Append-Only Triggers & Audit Hash Chain

* **What it does:** Makes historical offer terms and audit history **provably immutable** even inside the database layer.
* **How it works technically ([lib/migrations.ts](file:///e:/OfferTrust/lib/migrations.ts), [lib/audit.ts](file:///e:/OfferTrust/lib/audit.ts), [app/api/audit/verify/route.ts](file:///e:/OfferTrust/app/api/audit/verify/route.ts)):**
  * **SQLite Append-Only Triggers:** Both `offer_versions` and `audit_events` enforce `BEFORE UPDATE` and `BEFORE DELETE` triggers calling `RAISE(ABORT, ...)` — attempted historical edits or deletions fail at the SQLite engine level.
  * **SHA-256 Hash-Chained Audit Ledger:** Every state change appends an `audit_events` row whose `entry_hash = sha256(prev_hash + seq + actor + action + entity + payload + timestamp)`. Any HR or Admin can click **Verify audit chain** (`GET /api/audit/verify`) to recompute and validate every hash from entry `1` to `N`.

```mermaid
erDiagram
    users ||--o{ memberships : holds
    organizations ||--o{ memberships : employs
    organizations ||--o{ offers : issues
    users ||--o{ offers : receives
    offers ||--o{ offer_versions : "tracks immutable v1..vN"
    users ||--o{ candidate_submissions : uploads
    candidate_submissions ||--|| submission_extractions : extracts
    candidate_submissions ||--o{ verification_decisions : decides
    offers ||--o{ consent_grants : shares
    consent_grants ||--o{ access_requests : fulfills
    users ||--o{ fraud_reports : files
    fraud_reports ||--o{ blacklist_entries : enforces
```

---

## 5. Interactive Project Explorer & API Map

<details>
<summary><strong>Click to expand: Complete Project Directory Tree</strong></summary>

```text
OfferTrust/
├── app/
│   ├── page.tsx                              # Landing page + scroll-merged sign-in & Quick Demo Access
│   ├── sign-in/page.tsx                      # Role-tabbed login & self-registration
│   ├── demo/page.tsx                         # Interactive judge walkthrough, sample downloads & 1-click populator
│   ├── app/
│   │   ├── page.tsx                          # Candidate workspace (offers, uploads, comparator, fraud report, blacklist banner)
│   │   └── offers/[id]/page.tsx              # Candidate offer detail (accept/decline, revisions, consent builder & receipt)
│   ├── hr/
│   │   ├── page.tsx                          # HR workspace (issue offers, verification queue, cross-offer check, shared offers)
│   │   └── offers/[id]/page.tsx              # Official record view, lifecycle status, revision form & audit snippet
│   ├── admin/page.tsx                        # Platform Admin (org approvals, fraud investigations, blacklist appeals)
│   ├── coordinator/page.tsx                  # Placement Cell (aggregate stats, macro-analytics, fraud reporting)
│   ├── transparency/page.tsx                 # Public/authenticated compensation bands & verification integrity charts
│   ├── verify/page.tsx                       # Portable HMAC-SHA256 consent receipt verifier
│   └── api/
│       ├── auth/                             # sign-in, sign-up, sign-out
│       ├── app/                              # submissions, offers/[id]/status, consent, consent/[id]/revoke
│       ├── hr/                               # offers, offers/[id]/revise, offers/[id]/status, cross-check, access-requests, submissions/[id]/{verify,explain}
│       ├── admin/                            # organizations/[id]/decision, reports/[id]/{decision,appeal}
│       ├── demo/                             # populate, samples/[sample]
│       ├── documents/[id]/route.ts           # Private binary document server (401/403/404/200)
│       ├── reports/                          # POST fraud report + [id]/appeal
│       ├── audit/verify/route.ts             # Live SHA-256 chain verifier endpoint
│       ├── notifications/read/route.ts       # Mark notifications read
│       └── verify/route.ts                   # Machine-readable signed receipt verifier API
├── components/                               # Modular Server & Client UI components
│   ├── admin/admin-fraud-queue.tsx           # Admin fraud review & blacklist registry panel
│   ├── candidate/candidate-upload-panel.tsx  # Candidate upload form & submission history
│   ├── hr/
│   │   ├── hr-issue-offer-form.tsx           # Official v1 offer publishing form
│   │   ├── hr-shared-offers.tsx              # Consented shares, cross-check & access requests
│   │   └── hr-verification-queue.tsx         # Candidate submission verification queue
│   ├── audit-chain-verifier.tsx              # Interactive live hash-chain checker
│   ├── blacklist-banner.tsx                  # Active blacklist alert & inline appeal form
│   ├── consent-share-builder.tsx             # Field picker + live "What External HR Sees" preview
│   ├── cross-offer-checker.tsx               # Real-time candidate cross-offer lookup for Company B HR
│   ├── fraud-report-section.tsx              # Private fraud submission & tracking history
│   ├── frontpage-experience.tsx              # Sticky hero + Judge 1-click login bar
│   ├── login-footer.tsx                      # Compact verified demo-data footer
│   ├── notifications-panel.tsx               # Real-time in-app notification feed
│   ├── offer-comparator.tsx                  # Fixed vs. Variable compensation comparator
│   ├── offer-list.tsx                        # Candidate offer list & status badges
│   ├── offer-terms.tsx                       # Structured immutable compensation breakdown card
│   ├── receipt-token-panel.tsx               # Copyable HMAC verification link & /verify preview
│   ├── revision-timeline.tsx                 # Visual v1 to v2 diff timeline
│   ├── sign-in-form.tsx                      # WAI-ARIA sign-in & registration form UI
│   ├── site-nav.tsx                          # Role-aware responsive desktop & mobile navigation
│   ├── submission-inspector.tsx              # Side-by-side clause comparison & AI Discrepancy Explainer
│   ├── transparency-dashboard.tsx            # Interactive benchmark filter, sort, min/avg/max & Fixed/Variable UI
│   └── ui.tsx                                # Shared PageHeader, SectionTitle, Stat, StatusBanner & EmptyState primitives
├── lib/                                      # Core domain engines & SQLite data access
│   ├── ai-inspector.ts                       # Structured verification verdict & field comparison builder
│   ├── api-guards.ts                         # Shared route session, role & redirect helpers
│   ├── audit.ts                              # Append-only SHA-256 chain writer & full-chain verifier
│   ├── auth.ts                               # Session hydration, role guards & self-registration
│   ├── consent.ts                            # Field-level projection, cross-offer check, access requests & revocation
│   ├── db.ts                                 # Lazy SQLite connection, migrations runner & seed trigger
│   ├── demo-samples.ts                       # Programmatic PDF fixture generator (4 sample scenarios)
│   ├── documents.ts                          # Private document authorization helper
│   ├── extractor.ts                          # Dual PDF/image extractor & deterministic parser
│   ├── fraud.ts                              # Fraud reports, active blacklist checks & appeal resolution
│   ├── gemini-explainer.ts                   # Grounded discrepancy explainer (Gemini + deterministic fallback)
│   ├── gemini-extractor.ts                   # Gemini multimodal schema extractor + quote verification guard
│   ├── migrations.ts                         # Schema migrations (M1–M7), indexes & SQLite immutable triggers
│   ├── money.ts                              # Integer paise parsing & Indian Rupee formatting (₹12,00,000)
│   ├── notifications.ts                      # Centralized user, role & org notification delivery
│   ├── offer-form.ts                         # Official offer form validation & currency parsing
│   ├── offer-lifecycle.ts                    # Offer state transitions & candidate acceptance version pinning
│   ├── offer-queries.ts                      # Immutable version reads, payload hashing & blacklist queries
│   ├── offers.ts                             # Offer issuance, v2+ revisions & clean re-exports
│   ├── org-approvals.ts                      # Admin organization approval & suspension audit trail
│   ├── password.ts                           # scrypt hashing & timing-safe verification
│   ├── paths.ts                              # Local var/ & serverless Vercel /tmp/offertrust storage resolution
│   ├── queries.ts                            # Read queries for candidate, org, notifications & platform stats
│   ├── receipts.ts                           # HMAC-SHA256 signing & verification of shareable receipts
│   ├── seed.ts                               # Idempotent demo seeding (6 accounts, 3 orgs, sample letter)
│   ├── submissions.ts                        # File validation, exact/semantic duplicate detection & uploads
│   ├── transparency.ts                       # K-anonymity benchmarks (MIN_GROUP_SIZE = 2) & macro-analytics
│   ├── types.ts                              # Shared TypeScript unions & SHAREABLE_FIELDS
│   └── verification.ts                       # Historical version matching, queue listing & verify/reject writes
├── fixtures/OT-001-v1.pdf                    # Deterministic baseline PDF sample
└── scripts/                                  # Isolated production test runner & 7 test suites (80 assertions)
```

</details>

<details>
<summary><strong>Click to expand: API Routes & Role Access Matrix</strong></summary>

| Method & Route | Allowed Role(s) | Core Purpose |
|---|---|---|
| `POST /api/auth/sign-in`, `sign-up`, `sign-out` | Public / Session | `scrypt` authentication, self-registration, session revocation |
| `POST /api/demo/populate` | Public (Demo) | Idempotent full campus scenario setup (`OT-001`, `OT-002`, `OT-003`, uploads, consent request, fraud case) |
| `GET /api/demo/samples/[sample]` | Public | Downloads `original`, `altered`, `revision`, or `missing` PDF fixtures |
| `GET /api/documents/[id]` | Owner / Issuing Org HR | Streams stored PDF or PNG/JPEG/WebP with `private, no-store` (`401`/`403`/`404`) |
| `POST /api/app/submissions` | `CANDIDATE` | Uploads PDF/image, checks magic bytes & duplicates, runs AI/local extraction |
| `POST /api/app/offers/[id]/status` | `CANDIDATE` (owner) | Records `ACCEPTED` (pinned to version) or `DECLINED` |
| `POST /api/app/consent` & `.../revoke` | `CANDIDATE` (owner) | Creates field-restricted `ConsentGrant` (`existence_only` or fields) or revokes it immediately |
| `POST /api/hr/offers` & `.../[id]/revise` | `HR` (approved, non-blacklisted issuer) | Issues immutable `v1` or `vN+1` offer versions; enforces `ORG_BLACKLISTED` |
| `POST /api/hr/submissions/[id]/verify` | `HR` (issuing org) | Records `VERIFIED` or `REJECTED` with written evidence reason |
| `POST /api/hr/submissions/[id]/explain` | `HR` (issuing org) | Returns grounded discrepancy explanation + `[p.N]` source passages |
| `GET /api/hr/cross-check?email=...` | `HR` | Privacy-safe cross-offer lookup returning **only** consented fields |
| `POST /api/hr/access-requests` | `HR` | Sends consent request to candidate with stated purpose |
| `POST /api/admin/organizations/[id]/decision` | `ADMIN` | Approves or suspends employer registration with written reason |
| `POST /api/reports` & `.../[id]/appeal` | `CANDIDATE`, `HR`, `COORDINATOR` | Files private fraud reports or submits blacklist appeals |
| `POST /api/admin/reports/[id]/{decision,appeal}` | `ADMIN` | Dismisses or blacklists (`ACTIVE`), and resolves appeals (`LIFT_BLACKLIST` / `UPHOLD`) |
| `GET /api/verify?token=...` | Public (Signed Token) | Validates HMAC-SHA256 receipt & live consent status (`200` / `400` / `403`) |
| `GET /api/audit/verify` | `HR`, `ADMIN` | Recomputes and verifies entire SHA-256 `audit_events` hash chain |

</details>

<details>
<summary><strong>Click to expand: Tech Stack & Key Engineering Decisions</strong></summary>

* **Framework:** Next.js `16.4.6` (App Router, Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4`.
* **Database:** Built-in `node:sqlite` (`DatabaseSync` in WAL mode) — zero native compilation or external Postgres setup needed to run locally or evaluate in hackathons.
* **PDF Generation & Parsing:** `pdf-lib` + custom pure-JS stream parser ([lib/extractor.ts](file:///e:/OfferTrust/lib/extractor.ts)) requiring zero system binaries (`tesseract`/`poppler` not required for baseline demo), plus optional Gemini API (`GEMINI_API_KEY`) for scanned/image extraction and natural-language discrepancy summaries.
* **Security by Construction:** React `"use client"` boundary isolation, parameterized SQLite statements everywhere, `private, no-store` binary document responses, integer paise currency representation, and SQL-level immutable triggers.

</details>

---

## 6. Measured Test & Accuracy Results (80/80 Passed)

Verified on **`2026-11-29`** via `npm run check:all` against an isolated production `next start` server (`var/checks/run-jqLhq8/results.json`, extraction path: `local-pdf-parser`):

| Suite | Scope Verified | Passed | Duration |
|---|---|---|---|
| `phase1-check.mjs` | Auth, role routing, private PDF boundary (`200`/`401`/`403`/`404`) | **17 / 17** | 1,559 ms |
| `phase2-check.mjs` | Admin org approval, immutable `v1` issuance, SQLite triggers, integer paise math | **19 / 19** | 862 ms |
| `phase3-check.mjs` | PDF header validation, `ACCEPTED` pinned to `accepted_version_id`, notifications | **13 / 13** | 721 ms |
| `phase4-5-check.mjs` | Clause extraction, duplicate detection, altered fixed-pay diff, `v2` revision timeline | **6 / 6** | 1,200 ms |
| `phase6-check.mjs` | Access requests, field-level projection, revocation, `< 2` benchmark suppression | **5 / 5** | 565 ms |
| `phase7-check.mjs` | Private fraud reporting, admin blacklist, appeal & blacklist lift | **5 / 5** | 400 ms |
| `privacy-check.mjs` | Edge cases, PNG fallback (`image-manual-review`), `SEMANTIC_MATCH`, `existence_only` + `/api/hr/cross-check`, Coordinator reporting & `ORG_BLACKLISTED` block/lift, `/api/demo/populate`, `/verify` HMAC receipts & comparator | **15 / 15** | 1,678 ms |
| **Total** | **Full End-to-End Isolated Verification** | **80 / 80** | **~7.0 s** |

### Edge-Case Verification Highlights

| Edge Case | Expected & Observed System Behavior |
|---|---|
| **Altered Fixed vs. Variable (`OT-001-altered.pdf`)** | Headline CTC remains ₹12L, yet Fixed ₹12L vs. ₹10L and Variable ₹0 vs. ₹2L trigger side-by-side discrepancy flags + `[p.1]` excerpts + grounded explanation (`200`). |
| **Missing Salary Annexure (`OT-001-missing-annexure.pdf`)** | Leaves salary fields `null` instead of guessing; routes to manual review with explicit guidance. |
| **Blank Scanned PDF & PNG Scan (`image-manual-review`)** | Retained securely; flagged `MANUAL_REVIEW` cleanly without failing the upload. |
| **Re-uploaded or Re-encoded Variant** | Same bytes flagged as `EXACT_FILE_HASH`; modified bytes with same employer & reference flagged as `SEMANTIC_MATCH`. |
| **Authentic `v1` Uploaded After `v2` Revision** | Identified as **`Matches v1 · Superseded by v2`** instead of generating a false fraud alert. |
| **Wrong Recipient Upload** | Uploading someone else's genuine `OT-001` flags **`Recipient account`** mismatch. |
| **Revoked Consent / Tampered Receipt** | Immediate `403` on `/api/verify` and `revoked or expired` notice on Company B's `/hr` dashboard; zero leaked employer or salary terms. |

---

## 7. Deployment & Environment Configuration

* **Runtime Requirement:** Node `22.5+` (verified on Node `26.12`).
* **Persistent Disk (`var/`):** Deploy on any persistent Node host (**Render**, **Railway**, **Fly.io**, VPS) running `npm run build && npm run start` with a volume mounted for `var/offertrust.db` and `var/storage/`.
* **Environment Variables (`.env.example`):**
  * `SESSION_SECRET` — optional HMAC/session secret (auto-generates locally in dev if omitted)
  * `APP_URL` — public origin URL (default `http://localhost:3000`)
  * `OFFERTRUST_DATA_DIR` — custom persistent data directory path (defaults to `./var`)
  * `GEMINI_API_KEY` & `GEMINI_MODEL` — optional Google Gemini credentials (defaults to `gemini-4-hydrogen`; system works 100% deterministically offline when omitted)

---

### AI-Assisted Development Note

Built iteratively with coding-agent assistance while verifying all security boundaries programmatically:
- Server authorization (`401`/`403`/`404`), privacy projection, and `MIN_GROUP_SIZE = 2` suppression verified via `npm run check:all` (`80/80`).
- SQLite append-only triggers and SHA-256 audit hash chaining verified directly against `node:sqlite`.
- TypeScript strict check (`tsc --noEmit`), ESLint (`eslint .`), and Next.js `16.4.6` Turbopack production build verified cleanly with zero errors or warnings.
