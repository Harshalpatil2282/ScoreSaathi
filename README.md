<div align="center">

<img src="https://img.shields.io/badge/ScoreSaathi-Plan%20%E2%86%92%20Act%20%E2%86%92%20Verify-0F2942?style=for-the-badge" alt="ScoreSaathi" />

# ScoreSaathi

### *Understand Your Credit. Plan Your Payments. Track Your Progress.*

An India-focused, **INR-first** credit health, deterministic repayment planning, and report-to-report verification platform designed to turn confusing credit reports into calm, realistic, verifiable action.

<p>
  <a href="https://scoresaathi-web.onrender.com"><img src="https://img.shields.io/badge/Live%20App-Render%20Static-0D9488?style=flat-square&logo=render&logoColor=white" alt="Live App" /></a>
  <a href="https://drive.google.com/file/d/19CcMiIAfZzmSLuq_ssYbCSxuDdJMUpZW/view?usp=sharing"><img src="https://img.shields.io/badge/Presentation-View%20PPT%20Slides-4285F4?style=flat-square&logo=googledrive&logoColor=white" alt="View Presentation" /></a>
  <a href="https://scoresaathi-api.onrender.com/health"><img src="https://img.shields.io/badge/API-Health%20Check-0F2942?style=flat-square&logo=express&logoColor=white" alt="API Health" /></a>
  <img src="https://img.shields.io/badge/Tests-76%2F76%20Passing-16A34A?style=flat-square&logo=vitest&logoColor=white" alt="Tests Passing" />
  <img src="https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/PostgreSQL-Prisma%206-2D3748?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/FastAPI-pdfplumber-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Languages-EN%20%7C%20%E0%A4%B9%E0%A4%BF%20%7C%20%E0%A4%AE-D97706?style=flat-square" alt="Multilingual" />
</p>

**[Live Demo](#-live-deployment--demo-credentials)** • **[Presentation (PPT)](#-project-presentation)** • **[Architecture](#-system-architecture)** • **[UML & Flow Diagrams](#-uml-sequence--logic-diagrams)** • **[Features](#-key-features)** • **[Quick Start](#-local-development)** • **[API Overview](#-api-overview)**

</div>

---

## 📊 Project Presentation

> [!IMPORTANT]
> **Watch / Read the Full ScoreSaathi Presentation Deck** — covers the problem statement, user story, credit-score fundamentals, research gap, live workflow demo, architecture, security, and future scope.
>
> 🔗 **[Open ScoreSaathi Presentation (Google Drive)](https://drive.google.com/file/d/19CcMiIAfZzmSLuq_ssYbCSxuDdJMUpZW/view?usp=sharing)**

---

## 🌐 Live Deployment & Demo Credentials

> *Replace the URLs below with your exact deployed Render service URLs if they differ.*

| Service | Platform | URL |
|---|---|---|
| **Web Application** | Render Static Site | https://scoresaathi-web.onrender.com |
| **Backend REST API** | Render Web Service | https://scoresaathi-api.onrender.com/health |
| **PDF Parser Service** | Render Web Service | https://scoresaathi-parser.onrender.com/health |
| **Database** | Neon PostgreSQL | Managed Serverless PostgreSQL (`prisma/migrations`) |

### Synthetic Reviewer Demo Account
| Field | Value |
|---|---|
| **Email** | `demo@scoresaathi.in` |
| **Password** | `DemoPass@123` |
| **Demo Data** | Pre-seeded synthetic profile (**Aarav Kulkarni**) with 2 credit cards, 1 personal loan, Oct 2026 & Dec 2026 synthetic reports, a ₹35,000 repayment plan, a report comparison, a sample dispute draft, and downloadable synthetic PDFs |

> ⚠️ **Notice:** Demo data and sample PDFs are strictly **synthetic** (`SYNTHETIC DEMONSTRATION REPORT – NOT ISSUED BY ANY CREDIT BUREAU`). ScoreSaathi never asks for bureau passwords or OTPs and never guarantees specific score point increases.

---

## 🎯 Why ScoreSaathi?

Most credit apps in India stop at **showing a score** or pushing loan offers. Borrowers still struggle with:

- **Jargon-heavy reports** (`DPD`, `SMA`, `written-off`, `settled`, revolving utilisation).
- **Generic advice** that ignores their real monthly income, EMIs, and cash flow.
- **High recall burden** — juggling multiple due dates, 30% limits, APRs, and checkout card choices.
- **Zero closed-loop verification** — paying bills without confirming whether the next report updated.
- **English-only tools** that exclude millions of Hindi and Marathi speakers.

ScoreSaathi fixes this with a single, disciplined workflow:

```text
  PLAN  ─────────────────────►  ACT  ──────────────────────────►  VERIFY
  Upload PDF / Manual Entry     5-Step ₹ Budget Payment Plan      Upload Next Report
  Review & Confirm Accounts     Safe-to-Spend & Card Picker       Account-by-Account Match
  Rule-Based Analysis           Payday Split & .ics Export        Verified / Partial / Review
                                ScoreSaathi AI (EN / HI / MR)     Dispute Drafts + RBI Tracker
```

---

## 🏗 System Architecture

![ScoreSaathi System Architecture](docs/assets/system-architecture.png)

### Architectural Design Principles
- **Strict Separation of Concerns:** The browser never talks directly to PostgreSQL, FastAPI, Object Storage, or the AI service. Every request routes through the authenticated Express API.
- **Single Source of Truth (`@scoresaathi/shared`):** Domain contracts, Zod validation schemas, RBI constants, `cardAdvisor.ts`, `icsCalendar.ts`, and `paydaySplit.ts` are shared identically between frontend, backend, and tests.
- **Exact Money Math (Zero Floats):** PostgreSQL stores all currency as `DECIMAL(14,2)` and TypeScript executes every financial calculation in **integer paise** (`Math.round(amount * 100)`), eliminating IEEE-754 floating-point drift.
- **Deterministic vs. AI Boundary:**

| Responsibility | Handled By | AI Involved? |
|---|---|---|
| Utilisation %, overdue totals, credit age, rule observations | `analysisEngine.ts` | **No** (deterministic) |
| 5-step monthly payment allocation & shortfall stop | `plannerEngine.ts` | **No** (deterministic) |
| Safe-to-Spend & Card Picker split math | `cardAdvisor.ts` | **No** (deterministic) |
| Payday Split cycle window & paise reconciliation | `paydaySplit.ts` | **No** (deterministic) |
| RFC 5545 `.ics` phone calendar generation | `icsCalendar.ts` | **No** (deterministic) |
| Report-to-report account matching & diff statuses | `comparisonEngine.ts` | **No** (deterministic) |
| RBI dispute 21+9=30-day timeline & ₹100/day potential eligibility | `disputeService.ts` | **No** (deterministic) |
| Plain-language explanations (`EN` / `HI` / `MR`) & dispute drafts | **ScoreSaathi AI** (server-side) | **Yes** (de-identified only) |

---

## 🔄 Data Flow & Process Flow

### End-to-End Data Flow
![ScoreSaathi Data Flow](docs/assets/data-flow.png)

### End-to-End Process Flow
![ScoreSaathi Process Flow](docs/assets/process-flow.png)

---

## 📐 UML Sequence & Logic Diagrams

*(Rendered natively by GitHub in both Light and Dark themes.)*

### 1. Complete End-to-End UML Sequence Diagram (`PLAN → ACT → VERIFY`)

```mermaid
sequenceDiagram
    autonumber
    actor User as Borrower
    participant Web as React + Vite SPA
    participant API as Express REST API
    participant Storage as Private Object Storage (R2/S3)
    participant Parser as FastAPI PDF Parser
    participant DB as PostgreSQL (Prisma)
    participant AI as ScoreSaathi AI (Server-Side)

    rect rgb(235, 245, 255)
        Note over User,DB: Authentication Flow
        User->>Web: Enter Email & Password
        Web->>API: POST /api/auth/login
        API->>DB: Verify User & bcrypt Hash
        DB-->>API: User + RefreshSession Saved
        API-->>Web: 200 OK (JWT Access + HttpOnly Refresh Cookie)
    end

    rect rgb(240, 253, 250)
        Note over User,DB: Stage 1 — PLAN (Upload, Parse & Review)
        User->>Web: Upload Credit Report PDF
        Web->>API: POST /api/reports (multipart PDF)
        API->>API: Validate MIME, Size (10MB), %PDF- Magic Bytes
        API->>Storage: PutObject (private encrypted path)
        Storage-->>API: storageKey
        API->>DB: Insert CreditReport (status: UPLOADED)
        Web->>API: POST /api/reports/:id/process
        API->>Parser: POST /v1/parse-report (X-Service-Token)
        Parser->>Parser: pdfplumber Extraction (or Manual Fallback)
        Parser-->>API: Structured JSON Draft
        API->>DB: Save Draft (EXTRACTED / NEEDS_MANUAL_ENTRY)
        API-->>Web: Return Draft for Review
        User->>Web: Verify / Edit Accounts & Enquiries
        Web->>API: PATCH /api/reports/:id/confirm
        API->>DB: Transaction Save Accounts, DPD, Enquiries (CONFIRMED)
        API-->>Web: Deterministic Credit Analysis Observations
    end

    rect rgb(255, 251, 235)
        Note over User,AI: Stage 2 — ACT (Plan, Co-Pilot Tools & AI Coach)
        User->>Web: Enter Monthly Budget (INR)
        Web->>API: POST /api/plans
        API->>DB: Load Accounts & RBI Reporting Calendar
        API->>API: 5-Step Integer-Paise Planner Engine
        API->>DB: Save PaymentPlan & PaymentActions
        API-->>Web: Prioritised Plan + Shortfall Check
        User->>Web: Ask Question (English / Hindi / Marathi)
        Web->>API: POST /api/ai/chat
        API->>API: Check AI Consent & Redact PAN/OTP/Numbers
        API->>AI: Send De-Identified Summary Only
        AI-->>API: Structured Markdown Explanation
        API-->>Web: Render Safe Formatted Explanation
    end

    rect rgb(236, 253, 245)
        Note over User,DB: Stage 3 — VERIFY (Compare Consecutive Reports)
        User->>Web: Upload & Confirm Newer Report
        Web->>API: POST /api/reports/compare
        API->>DB: Load Previous Report, Latest Report & Linked Plan
        API->>API: Strict accountMatchKey Diff Engine
        API->>DB: Save ReportComparison & ReportChanges
        API-->>Web: Verified / Partially Verified / Review Statuses
    end
```

### 2. Zero-Recall Co-Pilot Sequence Diagram *(Card Picker, Payday Split & `.ics` Export)*

```mermaid
sequenceDiagram
    autonumber
    actor User as Borrower
    participant Web as React SPA
    participant API as Express API
    participant Shared as "@scoresaathi/shared Engine"
    participant DB as PostgreSQL
    participant Cal as Phone Calendar (Google / Apple / Outlook)

    User->>Web: Open Card Picker ("Should I Swipe This?")
    Web->>API: GET /api/accounts/card-advisor?amount=10000
    API->>DB: Fetch Latest Confirmed Cards & Target %
    DB-->>API: Active Credit Cards
    API->>Shared: evaluatePurchase() + computePortfolioSafeToSpend()
    Shared-->>API: Safe-to-Spend + Verdict (Use Card / Split / UPI)
    API-->>Web: Instant Card-by-Card Breakdown

    User->>Web: Open Payday Split Checklist (Salary Day)
    Web->>API: PATCH /api/users/me (salaryDayOfMonth)
    API->>DB: Persist Salary Day
    Web->>API: GET /api/plans/:id/payday-split
    API->>Shared: buildPaydaySplitChecklist()
    Shared-->>API: 3 Reconciled Buckets (Pay Now / Set Aside / Boost)
    API-->>Web: Copyable Checklist & Exact Rupee Amounts

    User->>Web: Click "Sync to Phone Calendar (.ics)"
    Web->>API: GET /api/plans/:id/calendar.ics
    API->>Shared: buildPlanIcsCalendar() (RFC 5545 CRLF, 75-octet fold)
    Shared-->>API: .ics Calendar Stream (Stable UIDs + VALARM)
    API-->>Web: Download text/calendar (.ics)
    User->>Cal: Import .ics File (No Duplicates on Re-Import)
```

### 3. Simple User Flow (`PLAN → ACT → VERIFY`)

```mermaid
flowchart LR
    subgraph S1["1. PLAN"]
        direction TB
        A["Upload PDF /\nManual Entry"] --> B["Parse & Review\nAccounts"]
        B --> C["Rule-Based\nCredit Analysis"]
    end

    subgraph S2["2. ACT"]
        direction TB
        D["5-Step Budget\nPayment Plan"] --> E["Payday Split &\nCard Picker"]
        E --> F[".ics Calendar &\nScoreSaathi AI"]
    end

    subgraph S3["3. VERIFY"]
        direction TB
        G["Upload Next\nCredit Report"] --> H["Compare Old\nvs New Report"]
        H --> I["Verified Progress\nor Dispute Draft"]
    end

    S1 --> S2 --> S3
```

### 4. Smart Payment Planner Logic (Deterministic 5-Step Engine)

```mermaid
flowchart TD
    A(["Input: Monthly Budget (INR)\n& Active Accounts"]) --> B["Step 1: Reserve Mandatory EMIs\n& Card Minimum Dues\n(by earliest due date)"]
    B --> C{"Step 2: Budget >=\nMandatory Total?"}
    C -- No --> Shortfall["STOP Surplus Planning\nShow Budget Shortfall Warning\n& Advise Contacting Lender"]
    Shortfall --> End1(["Save Warning Plan"])

    C -- Yes --> D["Calculate Surplus =\nBudget - Mandatory Total"]
    D --> E{"Any Overdue\nAmounts?"}
    E -- Yes --> F["Step 3: Clear Overdue Balances\n(Warn if unpaid or partial)"]
    E -- No --> G
    F --> G{"Any Card Above\nTarget Util (30%)?"}

    G -- Yes --> H["Step 4: Pay Highest\nUtilisation Card First"]
    H --> I{"Surplus\nLeft?"}
    I -- Yes --> G
    I -- No --> Save

    G -- No --> J["Step 5: Pay Highest\nInterest Rate (APR) First"]
    J --> Save["Save Plan & Map Dates\n(RBI Weekly Ref Calendar)"]
    Save --> Out(["Output: Action Table,\nPayday Checklist & .ics File"])
```

---

## ✨ Key Features

### Core Credit Workflow
- **PDF Upload, Extraction & Human Review:** Validates `.pdf` MIME, 10 MB limit, and `%PDF-` magic bytes. Extracts structured JSON via the authenticated **FastAPI + `pdfplumber`** service (`synthetic_demo_v1`, `cibil_generic_v1`, `indian_bureau_metadata_v1`). Scanned/unreadable PDFs safely route to manual entry. Users review and edit every field before confirming.
- **Credit Health Dashboard:** Reported score gauge with reporting date and synthetic badge, KPI cards, Recharts utilisation breakdown & historical score timeline, active plan progress, verification snapshot, and prioritized observations.
- **Deterministic Credit Analysis Engine:** Evaluates payment history, utilisation (adjustable 30% planning guideline), credit age, 90-day hard enquiries, closed-with-balance anomalies, and missing credit limits—each with priority, observed value, action, and limitation note.
- **Smart 5-Step Budget Payment Planner:**
  1. Reserve mandatory EMIs and card minimum dues by earliest due date.
  2. Check budget sufficiency — **stops** surplus planning immediately on shortfall and advises contacting lenders.
  3. Clear overdue balances (with explicit warnings if uncovered or partially covered).
  4. Iteratively pay down the highest-utilisation credit card toward the target guideline.
  5. Allocate remaining surplus to the highest interest-rate (APR) balance.
- **Report-to-Report Verification:** Matches consecutive reports using a normalized `accountMatchKey` (lender without corporate suffixes + account type + last 4 masked digits), compares balances, utilisation, overdue, account statuses, **DPD payment history**, enquiries, and scores (never claiming causation), and assigns `Verified`, `Partially Verified`, `Not Yet Reflected`, `No Expected Change`, or `Requires Manual Review`.
- **Dispute Assistance:** Requires explicit user accuracy attestation, generates editable verification letters via ScoreSaathi AI, tracks submission dates & complaint references, and monitors the RBI 30-day timeline.

### Zero-Recall Co-Pilot Tools (Reducing Cognitive Load)
- **Safe-to-Spend Rupee Limit per Card:** Exact floor calculation (`floor(limit × targetBps / 10000)`) ensures spending the displayed `₹` number never crosses the user's target %. Strictly pauses overdue/DPD cards at `₹0`.
- **"Should I Swipe This?" Pre-Purchase Card Picker (`/card-picker`):** Enter any planned expense (`₹`) for an instant deterministic verdict—**Best Card**, exact **Card + UPI/Debit Split** (`card + UPI === total`), or **Pay via UPI/Debit**—complete with combined portfolio warnings and temporary live balance adjustments.
- **Payday Split Checklist (`/payday-split`):** Persists the user's salary day (`1st–31st`, safely clamped in Feb/leap years & year-end rollovers) and splits the month's plan into 3 reconciled buckets (*Pay Immediately*, *Keep Aside / Auto-Pay*, *Credit-Health Boost*) with one-tap **Copy ₹**, **Copy Checklist**, and live **Mark Paid** sync.
- **One-Tap Phone Calendar Export (`.ics`):** RFC 5545 compliant (`CRLF`, UTF-8 75-octet byte-safe folding for `₹`/Devanagari, exclusive `DTEND`, stable `UID`s preventing duplicates on re-import, configurable `VALARM` reminders) compatible with **Google Calendar**, **Apple Calendar**, and **Outlook**.

### UX & Accessibility
- **Light Mode & Matte Charcoal Dark Mode** (inspired by Google AI Studio) with anti-flash startup script and `localStorage` persistence.
- Custom portal-rendered **`SelectDropdown`** controls (zero native clipped selects), animated **`ToggleSwitch`** controls, `tabular-nums` alignment for all INR values, XSS-safe **`MarkdownRenderer`** for AI responses, responsive mobile navigation drawer, and `RouteErrorBoundary`.

---

## 🇮🇳 Verified RBI Regulatory Reference Rules (2026)

Stored as configurable reference data (never guaranteed for individual lenders/bureaus):

| Rule | Circular / Effective Date | Summary |
|---|---|---|
| **Weekly Incremental Reporting** | `RBI/DOR/2025-26/119 & 117` (Effective **July 1, 2026**) | Reference dates on the **9th, 16th, 23rd, and last day of the month** (full month-end file due by the 5th of next month). Legacy fortnightly schedule (`RBI/2024-25/60`) also retained. |
| **Dispute Resolution & Compensation** | `RBI/2023-24/72` (Effective **April 26, 2024**) | **30 calendar days total** (**21** lender + **9** bureau). Delayed resolution references **₹100/day** explicitly labelled as *potential eligibility, not confirmed entitlement*. |

---

## 🧰 Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend (`apps/web`)** | React 19, TypeScript, Vite 6, React Router 7, Axios, Recharts, React Hook Form + Zod, Lucide React, CSS Modules |
| **Backend (`apps/api`)** | Node.js 20+, Express 4, TypeScript, Zod, JWT, `bcryptjs`, `helmet`, `express-rate-limit`, `multer` |
| **Database (`prisma/`)** | PostgreSQL (Neon / Render) + Prisma ORM 6.6.0 (**17 normalized models**, `DECIMAL(14,2)`, 2 migrations) |
| **PDF Service (`services/pdf-parser`)** | Python 3.11, FastAPI, `pdfplumber`, Pydantic v2, `reportlab`, `pytest` |
| **AI Coach** | Server-side **ScoreSaathi AI** (official Google GenAI SDK, configurable `GEMINI_MODEL`, safe educational fallback, `EN` / `HI` / `MR`) |
| **Storage** | Cloudflare R2 / AWS S3 private bucket with signed URLs (local private disk fallback in dev) |
| **Shared (`packages/shared`)** | TypeScript domain contracts, Zod schemas, RBI rules, `cardAdvisor`, `icsCalendar`, `paydaySplit` |
| **Deployment** | Render Blueprint (`render.yaml`) + Vercel SPA config (`apps/web/vercel.json`) |

> **Why PostgreSQL instead of MongoDB?** Credit reports, accounts, balances, payment plans, and comparisons are strongly relational financial records requiring ACID multi-table transactions and exact `DECIMAL(14,2)` types—PostgreSQL eliminates floating-point drift and orphaned records.

---

## 🗺 Application Routes (17 Pages)

| Stage | Route | Page |
|---|---|---|
| **Public** | `/` • `/login` • `/register` • `/forgot-password` | Landing, Auth & Password Reset |
| **Plan** | `/dashboard` | Credit Health Dashboard & Safe-to-Spend Strip |
| **Plan** | `/reports/upload` | PDF Upload, Sample PDFs & Manual Entry |
| **Plan** | `/reports/review` | Extracted Data Review, Edit & Analysis |
| **Plan** | `/accounts` | Account Details, Safe-to-Spend Badges & DPD History |
| **Act** | `/planner` | Smart 5-Step Budget Repayment Planner |
| **Act** | `/payday-split` | Payday Split Checklist (Salary-Date Auto-Pilot) |
| **Act** | `/card-picker` | "Should I Swipe This?" Pre-Purchase Checker |
| **Act** | `/calendar` | Payment Calendar, RBI Ref Dates & `.ics` Sync |
| **Act** | `/coach` | Multilingual ScoreSaathi AI Credit Coach |
| **Verify** | `/verification` | Report-to-Report Comparison & Timeline |
| **Verify** | `/disputes` | Dispute Letter Drafts & RBI 30-Day Tracker |
| **Account** | `/settings` • `/privacy` | Profile, Salary Day, Consents & Account Deletion |

---

## 🔌 API Overview

| Group | Endpoints |
|---|---|
| **System** | `GET /health` • `GET /ready` |
| **Auth** | `POST /api/auth/register` • `login` • `refresh` • `logout` • `forgot-password` • `reset-password` |
| **Users** | `GET /api/users/me` • `PATCH /api/users/me` • `DELETE /api/users/me` |
| **Reports** | `POST /api/reports` • `GET /api/reports` • `GET /api/reports/:id` • `POST /api/reports/:id/process` • `PATCH /api/reports/:id/confirm` • `DELETE /api/reports/:id` • `POST /api/reports/compare` |
| **Accounts** | `GET /api/accounts` • `GET /api/accounts/card-advisor` • `GET /api/accounts/:id` • `PATCH /api/accounts/:id` |
| **Plans** | `POST /api/plans` • `GET /api/plans` • `GET /api/plans/:id` • `GET /api/plans/:id/payday-split` • `GET /api/plans/:id/calendar.ics` • `PATCH /api/plans/:id/actions/:actionId` |
| **Comparisons** | `GET /api/comparisons` • `GET /api/comparisons/:id` |
| **AI** | `POST /api/ai/chat` • `POST /api/ai/explain` |
| **Disputes** | `POST /api/disputes` • `GET /api/disputes` • `GET /api/disputes/:id` • `PATCH /api/disputes/:id` |
| **Notifications** | `GET /api/notifications` • `PATCH /api/notifications/:id/read` |

Full request/response documentation lives in [docs/api-documentation.md](docs/api-documentation.md).

---

## 🔐 Security & Privacy

- **Auth & Sessions:** `bcrypt` password hashing, short-lived `15m` JWT access tokens in memory, rotating SHA-256-hashed `HttpOnly` refresh cookies, session revocation on password reset.
- **Data Isolation & Encryption:** Every protected query scopes by `userId` (prevents IDOR); AES-256-GCM field-level encryption for sensitive references; private PDF storage outside PostgreSQL; `%PDF-` magic-byte checks.
- **Service & AI Hardening:** Constant-time `X-Service-Token` between Express and FastAPI; `helmet`, strict CORS allowlist, route-specific rate limiters; PAN/card/email/phone/OTP redaction before outbound AI calls; prompt-injection delimiters; explicit `AI_ANALYSIS` consent toggle; XSS-safe React Markdown rendering.
- **User Rights:** Granular consent manager (`/privacy`), immutable `audit_logs`, and permanent account/PDF deletion. See [docs/security.md](docs/security.md) for pre-launch legal & DPDP Act 2023 requirements.

---

## 📂 Repository Structure

```text
ScoreSaathi/
├── apps/
│   ├── web/                # React 19 + TypeScript + Vite SPA (17 pages, Light/Dark UI)
│   └── api/                # Express + TypeScript REST API, engines & Vitest suites
├── services/
│   └── pdf-parser/         # Python FastAPI + pdfplumber service, Dockerfile & pytest suite
├── packages/
│   └── shared/             # Shared types, Zod schemas, RBI rules, cardAdvisor, icsCalendar, paydaySplit
├── prisma/
│   ├── schema.prisma       # 17 normalized PostgreSQL models
│   ├── migrations/         # SQL migrations (init + add_salary_day)
│   └── seed.ts             # Idempotent RBI calendars & synthetic demo user seed
├── docs/
│   ├── assets/             # Architecture, Data Flow & Process Flow diagrams
│   ├── architecture.md
│   ├── api-documentation.md
│   ├── deployment.md
│   └── security.md
├── .env.example
└── render.yaml             # Render Blueprint (Parser + API + Static Web)
```

---

## ✅ Automated Testing Summary

| Suite | Tests | Status |
|---|---|---|
| `apps/api/tests/plannerEngine.test.ts` | 11 | ✅ Passing |
| `apps/api/tests/comparisonEngine.test.ts` | 9 | ✅ Passing |
| `apps/api/tests/cardAdvisor.test.ts` | 16 | ✅ Passing |
| `apps/api/tests/icsCalendar.test.ts` | 10 | ✅ Passing |
| `apps/api/tests/paydaySplit.test.ts` | 10 | ✅ Passing |
| `apps/api/tests/services.test.ts` & `api.test.ts` | 8 | ✅ Passing |
| `apps/web/src/test/App.test.tsx` & `CardPicker.test.tsx` | 6 | ✅ Passing |
| `services/pdf-parser/tests/test_parser.py` | 6 | ✅ Passing |
| **Total** | **76** | **76 / 76 Passing** |

```powershell
# Run all Node/TS tests (API + Web)
npm test

# Run Python PDF parser tests
cd services/pdf-parser
python -m pytest -v

# Run full production build (shared + api + web)
npm run build
```

---

## 💻 Local Development

```powershell
# 1. Install dependencies
npm install
pip install -r services/pdf-parser/requirements.txt

# 2. Configure environment
Copy-Item .env.example .env
# Add your Neon/Postgres DATABASE_URL, DIRECT_URL, random secrets, and optional GEMINI_API_KEY

# 3. Generate Prisma client, apply migrations & seed synthetic demo data
npm run prisma:generate
npm run prisma:migrate:deploy
npm run prisma:seed

# 4. Run all 3 services (separate terminals)
# Terminal 1 — FastAPI PDF Parser (http://localhost:8000)
cd services/pdf-parser; uvicorn main:app --reload --port 8000

# Terminal 2 — Express API (http://localhost:4000)
npm run dev:api

# Terminal 3 — React Frontend (http://localhost:5173)
npm run dev:web
```

---

## 🚀 Deployment

See [docs/deployment.md](docs/deployment.md) for complete instructions:
- **Option A — All-on-Render ([render.yaml](render.yaml)):** Deploys `scoresaathi-parser`, `scoresaathi-api`, and `scoresaathi-web` (Static Site) connected to your persistent **Neon** PostgreSQL database.
- **Option B — Split Stack:** React on **Vercel** (`apps/web/vercel.json`) + Express & FastAPI on **Render** + **Neon** PostgreSQL + **Cloudflare R2** private bucket.

---

## 🗺 Roadmap

- [ ] OCR pipeline for scanned/image-based credit reports
- [ ] Dedicated layout parsers for Experian, Equifax, and CRIF High Mark
- [ ] Multi-month debt-payoff simulator (Avalanche vs. Snowball)
- [ ] Automated Email / WhatsApp / SMS reminders wired to the notification feed
- [ ] Account Aggregator (AA) regulated consent exploration & PWA push alerts
- [ ] Additional regional languages (Tamil, Telugu, Bengali, Gujarati, Kannada)

---

## 📄 Additional Documentation

- [System Architecture](docs/architecture.md)
- [REST API Reference](docs/api-documentation.md)
- [Deployment Guide](docs/deployment.md)
- [Security & Compliance Checklist](docs/security.md)

<div align="center">
  <sub>Built for transparency, accuracy, and borrower peace of mind. ScoreSaathi is not affiliated with TransUnion CIBIL, Experian, Equifax, CRIF High Mark, or the RBI.</sub>
</div>
