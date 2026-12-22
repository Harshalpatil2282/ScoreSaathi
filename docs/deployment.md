# ScoreSaathi Deployment Guide

## Option A: Deploy EVERYTHING on Render (Recommended for Prototype & Easy Debugging)

Yes — **all 4 components** (PostgreSQL, FastAPI PDF Parser, Express API, and React Static Site) run smoothly on Render with a single dashboard, centralized logs, and one Blueprint file (`render.yaml`).

### Steps for All-on-Render:
1. Push this repository to GitHub (ensure `.env` is NOT committed).
2. In Render Dashboard → **New → Blueprint**, select your GitHub repo.
3. Render reads `render.yaml` and creates:
   - `scoresaathi-db` (Render PostgreSQL)
   - `scoresaathi-parser` (Python FastAPI)
   - `scoresaathi-api` (Node.js Express)
   - `scoresaathi-web` (Static Site)
4. Generate secure secrets:
   ```bash
   # FIELD_ENCRYPTION_KEY (64 hex chars)
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   # PDF_PARSER_SERVICE_TOKEN
   node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
   ```
5. Fill in the `sync: false` environment variables on Render:
   - **scoresaathi-parser**: `PDF_PARSER_SERVICE_TOKEN`
   - **scoresaathi-api**: `FIELD_ENCRYPTION_KEY`, `PDF_PARSER_SERVICE_TOKEN`, `PDF_PARSER_URL`, `FRONTEND_URL`, `BACKEND_URL`, `GEMINI_API_KEY`, and Cloudflare R2 variables (optional during prototype demo)
   - **scoresaathi-web**: `VITE_API_BASE_URL=https://scoresaathi-api.onrender.com/api`
6. Run the synthetic seed once via Render Shell (on `scoresaathi-api`):
   ```bash
   npm run prisma:seed
   ```
7. Note on Render Free Tier: Services sleep after 15 min idle. Opening `/health` warms them up in ~30–45 seconds. If `scoresaathi-parser` is on a paid plan, convert it to a Render **Private Service** (`type: pserv`) so it is unreachable from the public internet.

---

## Option B: Split Stack (Vercel + Render + Neon + Cloudflare R2)

### 1. PostgreSQL — Neon
1. Create a new project in [Neon Console](https://console.neon.tech).
2. Copy both connection strings:
   - Pooled URL → `DATABASE_URL` (ends with `-pooler...`)
   - Direct URL → `DIRECT_URL` (non-pooled, required for Prisma migrations)
3. Run migrations & seed locally against Neon:
   ```bash
   DATABASE_URL="..." DIRECT_URL="..." npm run prisma:migrate:deploy
   DATABASE_URL="..." DIRECT_URL="..." npm run prisma:seed
   ```

### 2. Python PDF Parser — Render
- Root Dir: `services/pdf-parser`
- Build: `pip install -r requirements.txt`
- Start: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Health check: `/health`
- Set `PDF_PARSER_SERVICE_TOKEN` and `ENVIRONMENT=production`.

### 3. Node.js Express API — Render
- Build: `npm install && npm run prisma:generate && npm run build:api`
- Start: `npm run prisma:migrate:deploy && npm --workspace=@scoresaathi/api run start`
- Health check: `/health`
- Binds automatically to `0.0.0.0:$PORT`.
- Set `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` when frontend and backend are on different domains.

### 4. React Frontend — Vercel
- Root Directory: `apps/web`
- Framework Preset: `Vite`
- Build Command: `npm --prefix ../.. run build:web` (or run from repo root with output `apps/web/dist`)
- `apps/web/vercel.json` is already included for SPA client-side routing rewrites.
- Set `VITE_API_BASE_URL=https://<your-render-api>.onrender.com/api`.

### 5. Private Object Storage — Cloudflare R2
1. Create a **private** bucket named `scoresaathi-private-reports`.
2. Do NOT enable public access.
3. Generate an R2 API token with Read/Write object permissions.
4. Set:
   - `OBJECT_STORAGE_PROVIDER=r2`
   - `OBJECT_STORAGE_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`
   - `OBJECT_STORAGE_BUCKET=scoresaathi-private-reports`
   - `OBJECT_STORAGE_ACCESS_KEY=...`
   - `OBJECT_STORAGE_SECRET_KEY=...`
   - `OBJECT_STORAGE_REGION=auto`

---

## Local Development Quick Start

```bash
# 1. Install Node dependencies
npm install

# 2. Generate Prisma client
npm run prisma:generate

# 3. Copy .env.example to .env and configure PostgreSQL (Neon or local)
cp .env.example .env

# 4. Run migrations & seed synthetic demo account
npm run prisma:migrate:deploy
npm run prisma:seed

# 5. Start Python PDF parser (Terminal 1)
cd services/pdf-parser
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# 6. Start Express API (Terminal 2)
npm run dev:api

# 7. Start React frontend (Terminal 3)
npm run dev:web
```
Demo login: `demo@scoresaathi.in` / `DemoPass@123` (synthetic data only).
