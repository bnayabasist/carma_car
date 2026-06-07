# SRS & Architecture Conformance

How the delivered MVP maps to the planned SRS / Technical Design, and where it
deviates (with justification). Cross-check the FR/NFR numbers against your own
SRS document where noted.

## Architecture — as designed

Three-tier monolith, exactly as in the Technical Design Document:

| Tier      | Planned            | Delivered                                   |
|-----------|--------------------|---------------------------------------------|
| Frontend  | SPA                | React 18 + Vite, React Router               |
| Backend   | REST API           | FastAPI + SQLAlchemy 2.0 + Pydantic v2      |
| Database  | Relational         | MySQL (local) / PostgreSQL (cloud)          |
| Auth      | Token-based        | JWT (HS256), bcrypt password hashing        |

## Functional requirements — delivered

| Capability                                   | Status | Notes |
|----------------------------------------------|:------:|-------|
| Register / login (JWT)                        |   ✅   | bcrypt-hashed passwords |
| Search vehicle by license plate              |   ✅   | public, free preview |
| Report preview (date, score, dynamic price)  |   ✅   | preview never exposes full findings |
| Dynamic pricing (decays with age)            |   ✅   | `base × max(0.3, 1 − days/365)` |
| Rule-based recommendation score              |   ✅   | keyword deductions, 0–100 |
| Upload report (+ optional PDF)               |   ✅   | multipart; magic-byte PDF validation |
| Purchase to unlock full report + PDF         |   ✅   | access-controlled |
| Uploader earns credit on each sale (FR-9)     |   ✅   | 70% of sale price |
| Admin: manage reports, users                  |   ✅   | status changes, listings |
| Fast filtered queries (NFR-2)                 |   ✅   | indexes on `vehicle_id`, `status` |

## Enhancements beyond the original SRS

Added during development; documented here so they are clearly intentional, not scope creep:

- **My Reports** — uploaders see all reports they submitted.
- **Owner repair-proof workflow** — vehicle owners upload evidence that faults were
  fixed; admin approves; a traffic-light badge (verified / pending / issues) appears
  on each report.
- **Edit & soft-delete** — owners/admin can edit a report (score recomputed) and
  remove it from the marketplace.

## Justified deviations

- **Database: MySQL → PostgreSQL in the cloud.** Free hosting tiers favour managed
  Postgres. SQLAlchemy makes this a driver + URL change; the ORM models are identical.
- **Storage: local disk → S3/Cloudflare R2.** Cloud hosts are stateless (the local
  filesystem is wiped on each deploy). A `Storage` Protocol abstraction was built so
  the backend is selected by one env var (`STORAGE_BACKEND`).
- **Rule-based scoring, not ML.** The available data and MVP scope did not justify a
  model; the rule engine is explainable and deterministic (easier to demo and defend).
- **Owner identity is self-asserted, not DMV-verified.** There is no national vehicle
  registry integration. "Verification" = license-plate match + admin approval, and the
  national ID is stored only as a salted one-way hash. This is an explicit MVP boundary.
- **Schema management via `create_all`, not migrations.** Fine for greenfield deploys;
  one column added to an existing table required a manual `ALTER` (documented in README).
  A migration tool (Alembic) would be the production-grade choice.
