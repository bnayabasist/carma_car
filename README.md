# CarMa — Vehicle Inspection Report Marketplace

CarMa is a marketplace for second-hand vehicle inspection reports. Buyers search
by license plate, see free previews (date, recommendation score, dynamic price),
and pay to unlock full findings. Uploaders earn credit on every sale. Vehicle
owners can prove they fixed faults by uploading repair evidence reviewed by an admin.

> Academic project for a Software Engineering course.

---

## Features

- **Search** by license plate; free previews with dynamic pricing `base × max(0.3, 1 − days/365)`.
- **Authentication** — Supabase Auth (email + password).
- **Upload reports** with optional PDF; automatic rule-based recommendation score.
- **Purchase** to unlock full findings + PDF; uploader receives 70% credit.
- **My Reports** — uploaders see all submitted reports.
- **Owner repair-proof workflow** — owner uploads evidence (national ID + PDF); admin approves/rejects; traffic-light badge: 🟢 verified · 🟡 pending · 🔴 issues.
- **Admin panel** — manage report status, users, and repair proofs.

## Tech stack

| Layer      | Technology                                        |
|------------|---------------------------------------------------|
| Frontend   | React 18 + Vite, React Router — deployed on Vercel |
| Backend    | Supabase Edge Functions (Deno / TypeScript)        |
| Auth       | Supabase Auth (email + password)                  |
| Database   | Supabase PostgreSQL with Row-Level Security        |
| Storage    | Supabase Storage (reports + repair-proofs buckets)|

## Repository structure

```
supabase/
  config.toml                         # local dev config
  migrations/
    20240101000000_initial_schema.sql  # full schema: tables, enums, RLS, triggers
  functions/
    upload-report/index.ts            # score + vehicle upsert + file upload
    get-report/index.ts               # access-gated full report + signed PDF URL
    purchase-report/index.ts          # atomic purchase + uploader credit
    submit-repair/index.ts            # repair proof submission + national-ID hash
frontend/
  src/
    lib/supabase.js                   # Supabase client + edge-function helper
    auth.jsx                          # AuthContext wrapping Supabase Auth
    pages/                            # 10 pages (Search, Report, Upload, Admin…)
    components/                       # Navbar, RepairBadge
vercel.json                           # Vercel build + SPA rewrite config
.env.example                          # env var template (copy to frontend/.env.local)
```

## Setup

### Prerequisites

- Node.js 18+
- [Supabase CLI](https://supabase.com/docs/guides/cli) (for local dev)
- A free Supabase project at [supabase.com](https://supabase.com)

### 1. Create Supabase project

1. Create a new project at [supabase.com](https://supabase.com).
2. Go to **SQL Editor** and run the full contents of `supabase/migrations/20240101000000_initial_schema.sql`.
3. Go to **Storage** → create two buckets: `reports` (private) and `repair-proofs` (private).

### 2. Configure environment variables

```bash
# Create frontend/.env.local from the template
cp .env.example frontend/.env.local
# Then fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
# (Supabase Dashboard → Project Settings → API)
```

### 3. Run the frontend

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
```

## Environment variables

| Variable                  | Where to get it                                      |
|---------------------------|------------------------------------------------------|
| `VITE_SUPABASE_URL`       | Supabase Dashboard → Project Settings → API → Project URL |
| `VITE_SUPABASE_ANON_KEY`  | Supabase Dashboard → Project Settings → API → anon key   |

Secrets never live in the repository — only `.env.example` placeholders do.

## Deployment

### Frontend → Vercel

1. Import the repo in [Vercel](https://vercel.com).
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as Environment Variables.
3. Vercel reads `vercel.json` automatically — no extra config needed.

### Edge Functions → Supabase

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy upload-report
supabase functions deploy get-report
supabase functions deploy purchase-report
supabase functions deploy submit-repair
```

## Security & privacy

- All secrets are in env vars (git-ignored); nothing sensitive is committed.
- Passwords are handled entirely by Supabase Auth (bcrypt internally).
- National IDs (ת.ז) are stored **only** as a one-way SHA-256 hash — never returned by any API.
- Paid content (report PDF, repair proof) is behind Supabase Storage signed URLs generated server-side.
- Row-Level Security enforces access at the database level for every table.

## Admin account

To promote a user to admin, run in Supabase SQL Editor:

```sql
UPDATE profiles SET role = 'admin' WHERE id = '<user-uuid>';
```

## Demo accounts

| Role  | Email                       |
|-------|-----------------------------|
| Admin | benayabasistgibui@gmail.com |
| Buyer | bnaya@gmail.com             |

(Passwords shared separately, not in the repository.)
