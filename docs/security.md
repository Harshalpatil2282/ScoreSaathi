# ScoreSaathi Security & Compliance Notes

## Implemented Technical Controls

1. **Authentication & Sessions**
   - Passwords hashed with bcrypt (`BCRYPT_ROUNDS` configurable).
   - Short-lived JWT access tokens (`15m`) kept in memory on the frontend.
   - Rotating opaque refresh tokens stored as SHA-256 hashes in `refresh_sessions` table, delivered via `HttpOnly` cookies.
   - Password reset tokens stored hashed, single-use, expiring, with anti-enumeration responses and full session revocation upon reset.

2. **Authorisation & Data Isolation**
   - Every protected database query scopes records by `userId: req.userId` to prevent Insecure Direct Object Reference (IDOR).
   - Upload/download of PDFs is strictly scoped per `users/{userId}/reports/...` object keys with time-limited signed URLs.

3. **Data & Secret Protection**
   - AES-256-GCM field-level encryption for sensitive identifiers (`encryptedPan`, `encryptedAccountRef`, `encryptedPanRef`).
   - Exact monetary storage using PostgreSQL `DECIMAL(14,2)` and integer paise math in TypeScript.
   - PDFs validated by MIME type, extension, size limit, and `%PDF-` magic bytes.
   - FastAPI internal service authenticated via constant-time `X-Service-Token` comparison.
   - Gemini API key resides strictly on the Express backend; never exposed to Vite/React.
   - Redactor removes PAN-like strings, card numbers, emails, phone numbers, and OTP/password references before calling Gemini.
   - Structured logs automatically redact sensitive keys.
   - `Helmet`, strict CORS allowlist, and route-specific rate limiters (`general`, `auth`, `ai`).

4. **AI Safety & Prompt-Injection Defences**
   - Untrusted text wrapped in `<deidentified_context>` and `<untrusted_user_input>` delimiters.
   - System prompt forbids score guarantees, financial calculation overrides, or following instructions embedded in report text.
   - Explicit AI consent check (`AI_ANALYSIS`) before sending any context to Gemini.

5. **Auditability & User Rights**
   - `audit_logs` records registrations, logins, resets, report uploads/confirmations/deletions, plan generations, comparisons, and dispute updates.
   - Granular consent management (`/privacy`).
   - Permanent account deletion (`DELETE /api/users/me`) deletes object storage files and cascades database rows.

## Required Legal & Compliance Review Before Public Launch

Technical safeguards alone do **not** establish legal compliance or regulatory certification. Before accepting real Indian consumer credit reports in production, complete:

- **DPDP Act, 2023 Compliance Review**: Data fiduciary notice, grievance officer appointment, retention schedule, verifiable deletion workflows, and breach notification SOP.
- **RBI / CIC Regulations**: Confirm permitted use of consumer-uploaded credit reports, ensure zero unauthorized scraping, and periodically verify updates to RBI reporting calendars and dispute compensation circulars.
- **Information Security**: Independent VAPT / penetration testing, KMS-managed encryption keys, immutable audit log backups, and automated dependency scanning.
- **Legal Terms & Disclaimers**: Lawyer-reviewed Terms of Service, Privacy Policy, and Financial Disclaimer confirming ScoreSaathi does not provide regulated investment/credit advisory or guarantee score outcomes.
- **Secret Rotation & Hosting**: Use private networking between Express and FastAPI, enforce HTTPS/HSTS, disable `EXPOSE_DEV_RESET_TOKEN`, and use Cloudflare R2/AWS S3 (never ephemeral local disk) for production PDF storage.
