# ScoreSaathi System Architecture

## 1. High-Level Overview

ScoreSaathi is an India-focused credit health and repayment verification platform structured around a strict **Plan → Act → Verify** workflow.

```
┌───────────────────────────┐
│   React + Vite Frontend   │  (Vercel or Render Static Site)
│   TypeScript • Recharts   │
└─────────────┬─────────────┘
              │ HTTPS REST + HttpOnly Refresh Cookie
              ▼
┌───────────────────────────┐       ┌──────────────────────────┐
│  Node.js + Express API    │──────▶│  Python FastAPI Parser   │
│  TypeScript • Prisma ORM  │ X-Svc │  pdfplumber • Modular    │
└─────┬───────┬───────┬─────┘ Token └──────────────────────────┘
      │       │       │
      ▼       ▼       ▼
┌──────────┐ ┌──────┐ ┌────────────────────────┐
│PostgreSQL│ │Gemini│ │ Private Object Storage │
│Neon/Rendr│ │ SDK  │ │ Cloudflare R2 / S3     │
└──────────┘ └──────┘ └────────────────────────┘
```

## 2. Deterministic vs AI Boundary

| Capability | Engine | AI Involved? |
|---|---|---|
| Credit utilisation, overdue totals, credit age, rule observations | `apps/api/src/services/analysisEngine.ts` | **NO (Deterministic)** |
| 5-step budget-based payment allocation (paise precision) | `apps/api/src/services/plannerEngine.ts` | **NO (Deterministic)** |
| Report-to-report account matching & verification | `apps/api/src/services/comparisonEngine.ts` | **NO (Deterministic)** |
| RBI dispute 21+9=30-day timeline & ₹100/day potential eligibility | `apps/api/src/services/disputeService.ts` | **NO (Deterministic)** |
| Plain-language explanations (English / हिन्दी / मराठी) | `apps/api/src/integrations/gemini.ts` | YES (De-identified) |
| Dispute letter draft from user-confirmed facts | `apps/api/src/integrations/gemini.ts` | YES (User reviews) |

## 3. Verified Regulatory Reference Rules (as of 2026)

1. **Credit Information Reporting Calendar (`ReportingCalendar` table)**
   - **Current default**: RBI Amendment Directions dated December 4, 2025 (`RBI/DOR/2025-26/119 & 117`), **effective July 1, 2026** — weekly incremental reference dates on the **9th, 16th, 23rd, and last day of the month** (month-end full file due by 5th of succeeding month).
   - **Legacy schedule retained**: Fortnightly (15th and month-end, `RBI/2024-25/60`, effective Jan 1, 2025).
   - Always treated as configurable reference data; never guaranteed for an individual lender or bureau.

2. **Dispute Resolution Timelines**
   - RBI Circular `RBI/2023-24/72` (`DoR.FIN.REC.48/20.16.003/2023-24`), effective April 26, 2024.
   - **30 calendar days total**: 21 days (Credit Institution / lender) + 9 days (Credit Information Company / bureau).
   - Potential compensation of ₹100/calendar day beyond 30 days (always displayed as **potential eligibility, not confirmed entitlement**).

## 4. Database Models (`prisma/schema.prisma`)

17 relational PostgreSQL models using `DECIMAL(14,2)` for all monetary values (never float):
- `User`, `UserProfile`, `Consent`, `RefreshSession`, `PasswordResetToken`
- `ReportingCalendar`
- `CreditReport`, `CreditAccount`, `PaymentHistory`, `CreditEnquiry`
- `PaymentPlan`, `PaymentAction`
- `ReportComparison`, `ReportChange`
- `Dispute`, `Notification`, `AuditLog`

## 5. Technical Risks & Mitigations

- **Varying PDF bureau formats**: Solved with pluggable `ParserRegistry` + mandatory user review/correction screen + manual entry fallback (never fabricates data).
- **Render free-tier cold starts**: First API or parser call after inactivity may take 30–50s; frontend surfaces clear loading states and `/health` endpoints keep monitoring simple.
- **Cross-site cookies when frontend & backend are on different domains**: Configure `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` in production (already configured in `render.yaml`).
- **Prompt injection from uploaded reports**: Uploaded PDFs are never passed directly to Gemini; only de-identified structured summaries wrapped in `<deidentified_context>` tags are sent.
