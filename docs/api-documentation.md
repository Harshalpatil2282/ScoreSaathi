# ScoreSaathi REST API Documentation

Base URL (local): `http://localhost:4000`

All responses follow a consistent envelope:
```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message"
}
```
Errors return:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable safe error message"
  }
}
```

## System
- `GET /health` — Liveness probe
- `GET /ready` — Database connectivity + Gemini/Parser config readiness

## Authentication (`/api/auth`)
- `POST /api/auth/register` — Register user, hash password, create profile & consent rows, issue JWT access token + HttpOnly refresh cookie
- `POST /api/auth/login` — Authenticate user, create refresh session
- `POST /api/auth/refresh` — Rotate HttpOnly refresh token and issue new short-lived access token
- `POST /api/auth/logout` — Revoke refresh session and clear cookies
- `POST /api/auth/forgot-password` — Generate SHA-256 hashed time-limited reset token (anti-enumeration response)
- `POST /api/auth/reset-password` — Reset password and revoke all existing refresh sessions

## Users (`/api/users`, protected)
- `GET /api/users/me` — Profile, financial defaults, and consent records
- `PATCH /api/users/me` — Update profile, language, budget defaults, and consents
- `DELETE /api/users/me` — Delete uploaded PDFs from storage and permanently delete user account (cascade)

## Reports (`/api/reports`, protected)
- `POST /api/reports` — Multipart PDF upload (`file`) or `{ manualMode: true }`
- `GET /api/reports` — List current user's reports
- `GET /api/reports/:id` — Report details, accounts, enquiries, deterministic analysis, and optional signed download URL
- `POST /api/reports/:id/process` — Send PDF to FastAPI parser (`X-Service-Token`) and store extracted draft
- `PATCH /api/reports/:id/confirm` — Confirm reviewed/corrected accounts & enquiries in a DB transaction
- `DELETE /api/reports/:id` — Delete report & stored PDF
- `POST /api/reports/compare` — Compare two reports (optionally linked to a `paymentPlanId`)

## Accounts (`/api/accounts`, protected)
- `GET /api/accounts` — Accounts from latest confirmed report (or `?reportId=`)
- `GET /api/accounts/:id` — Detailed account view with payment history & linked disputes
- `PATCH /api/accounts/:id` — Update credit limit, minimum due, EMI, APR, due day, notes

## Planner (`/api/plans`, protected)
- `POST /api/plans` — Generate and persist deterministic 5-step monthly repayment plan
- `GET /api/plans` — List user's saved payment plans
- `GET /api/plans/:id` — Full plan with actions and reporting reference calendar
- `PATCH /api/plans/:id/actions/:actionId` — Mark action `COMPLETED` / `PENDING` / `PARTIAL` / `SKIPPED`

## Comparisons (`/api/comparisons`, protected)
- `GET /api/comparisons` — List historical report comparisons
- `GET /api/comparisons/:id` — Detailed field-by-field verification changes

## AI Credit Coach (`/api/ai`, protected & rate-limited)
- `POST /api/ai/chat` — Multilingual (`en`/`hi`/`mr`) Gemini chat using de-identified context
- `POST /api/ai/explain` — Structured explanation (`REPORT_SUMMARY`, `PAYMENT_PLAN`, `OBSERVATION`, `TERM`, `DISPUTE_DRAFT`)

## Disputes (`/api/disputes`, protected)
- `POST /api/disputes` — Save dispute draft (requires accuracy attestation)
- `GET /api/disputes` — List disputes with computed RBI timeline & potential eligibility
- `GET /api/disputes/:id` — Dispute detail
- `PATCH /api/disputes/:id` — Update status, complaint reference, submission/resolution dates, letter draft

## Notifications (`/api/notifications`, protected)
- `GET /api/notifications` — Unread count and notification history
- `PATCH /api/notifications/:id/read` — Mark notification as read
