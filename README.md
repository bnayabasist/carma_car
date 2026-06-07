# CarMa — Vehicle Inspection Report Marketplace

CarMa is a marketplace for second-hand vehicle inspection reports. Buyers search
by license plate, see free previews (inspection date, recommendation score and a
time-based dynamic price), and pay to unlock the full findings. Uploaders earn
credit on every sale. Vehicle **owners** can prove they fixed the faults found in
a report by uploading evidence, which an admin reviews — surfacing a colored
"repair status" badge on the report.

> Academic project for a Software Engineering course. Stack/cloud choices are
> intentionally lightweight; the focus is a working end-to-end MVP.

---

## Features

- **Search** vehicles by license plate; free report previews with dynamic pricing.
- **Authentication** — register / login with JWT (bcrypt-hashed passwords).
- **Upload reports** with an optional PDF; an automatic rule-based recommendation score.
- **Purchase** to unlock full findings + the PDF; the uploader receives credit.
- **My Reports** — uploaders see all reports they submitted.
- **Owner repair-proof workflow** — a logged-in owner submits repair evidence
  (license plate + national ID + PDF); an admin approves/rejects; reports show a
  traffic-light badge: 🟢 verified · 🟡 pending · 🔴 issues.
- **Admin panel** — manage report status, users, and review repair proofs.

## Tech stack

| Layer    | Technology                                            |
|----------|-------------------------------------------------------|
| Frontend | React 18 + Vite, React Router                         |
| Backend  | FastAPI, SQLAlchemy 2.0, Pydantic v2                  |
| Auth     | JWT (PyJWT, HS256), passlib/bcrypt                    |
| Database | MySQL 8 (InnoDB, utf8mb4) via PyMySQL                 |
| Storage  | Local disk with an S3-ready abstraction (`file_storage.py`) |

## Architecture

Three-tier monolith:

```
React SPA (Vite, :5173)  ──/api──▶  FastAPI (:8000)  ──▶  MySQL (carma_db)
                                          │
                                          └─▶  PDF storage (local ./uploads, S3-ready)
```

In development the Vite dev server proxies `/api` to the backend, avoiding CORS.

## Repository structure

```
config.py          # central config: reads env vars / .env (no secrets in code)
database.py        # SQLAlchemy engine + session (get_db dependency)
Models.py          # ORM models: User, Vehicle, InspectionReport, Purchase, RepairProof
schemas.py         # Pydantic request/response schemas
services.py        # auth, dynamic pricing, scoring, repair-status logic
routes.py          # all API endpoints
file_storage.py    # PDF validation + storage abstraction (local now, S3 later)
create_db.py       # one-off: create database + tables
main.py            # FastAPI app entrypoint
requirements.txt   # backend dependencies
.env.example       # environment-variable template (copy to .env)
frontend/          # React (Vite) single-page app
```

## Prerequisites

- Python 3.11+
- Node.js 18+
- MySQL 8+ (running locally or reachable via `DATABASE_URL`)

## Setup

### 1. Backend

```bash
# from the repository root
python -m venv venv
venv\Scripts\activate        # Windows  (use: source venv/bin/activate on macOS/Linux)
pip install -r requirements.txt

# configure environment
copy .env.example .env        # Windows (use: cp on macOS/Linux)
#   then edit .env and set DATABASE_URL + a strong SECRET_KEY
#   generate one with:  python -c "import secrets; print(secrets.token_urlsafe(48))"

# create the database and tables
python create_db.py

# run the API (http://localhost:8000, docs at /docs)
uvicorn main:app --reload --port 8000
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api to http://localhost:8000)
```

## Environment variables

All configuration comes from environment variables (loaded from `.env` locally).
**Secrets never live in the repository** — only `.env.example` placeholders do.

| Variable                      | Description                                  | Example                                                |
|-------------------------------|----------------------------------------------|--------------------------------------------------------|
| `DATABASE_URL`                | SQLAlchemy connection URL                    | `mysql+pymysql://root:PASSWORD@localhost:3306/carma_db`|
| `SECRET_KEY`                  | JWT signing key (long random string)         | `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ALGORITHM`                   | JWT algorithm                                | `HS256`                                                |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime in minutes                    | `60`                                                   |

## Database notes

- `python create_db.py` creates the `carma_db` database and all tables from the models.
- Tables are created from `Models.py`; `repair_proofs` is created automatically.
- **Adding a column to an existing table** is not handled by `create_all`. For
  example, the `inspection_reports.file_key` column was added via:
  `ALTER TABLE inspection_reports ADD COLUMN file_key VARCHAR(255) NULL;`

## API overview

| Area      | Endpoint                                   | Notes                              |
|-----------|--------------------------------------------|------------------------------------|
| Auth      | `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me` | JWT |
| Vehicles  | `GET /api/vehicles/{plate}`                | public preview                     |
| Reports   | `POST /api/reports` · `GET /api/reports/{id}` · `GET /api/reports/mine` | upload is multipart |
| Reports   | `GET /api/reports/{id}/file` · `/score` · `/repairs` | file is access-controlled    |
| Repairs   | `POST /api/repairs` · `GET /api/repairs/{id}/file` | owner submits proof          |
| Purchases | `POST /api/purchases?report_id=` · `GET /api/purchases/history` |                   |
| Admin     | `/api/admin/reports` · `/api/admin/users` · `/api/admin/repairs` | admin only         |

Interactive API docs: `http://localhost:8000/docs`.

## Security & privacy

- Configuration/secrets are in `.env` (git-ignored), never committed.
- Passwords are bcrypt-hashed; national IDs (ת.ז) are stored **only** as a salted
  one-way hash and are never returned by the API.
- Paid content (report PDF) is access-controlled; repair-proof files require login.

## Testing

```bash
pip install -r requirements-dev.txt
pytest
```

18 tests covering the critical paths:
- **Unit** — dynamic pricing, rule-based scoring, password hashing + JWT, repair-status logic.
- **Integration** (FastAPI `TestClient` + in-memory SQLite) — full marketplace flow
  (register → login → upload → search → purchase → view), the owner repair-proof
  approval flow (submit → admin approve → verified), report edit + soft-delete, and
  key error paths (double purchase, license-plate mismatch).

## Deployment

The app deploys to any cloud (Render / Railway / Fly.io / etc.):

- Provision a managed database and set `DATABASE_URL`; set `SECRET_KEY` and the
  other variables as host environment variables (do **not** ship `.env`).
- Run `python create_db.py` once against the managed DB.
- Serve the API with `uvicorn main:app`; build the frontend with
  `npm run build` and serve the static `dist/` (e.g. via the same host or a CDN).

## Demo accounts

| Role  | Email                          |
|-------|--------------------------------|
| Admin | benayabasistgibui@gmail.com    |
| Buyer | bnaya@gmail.com                |

(Passwords are shared separately, not stored in the repository.)
