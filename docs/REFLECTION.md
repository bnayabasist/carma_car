# Reflection — Lessons Learned

> Draft based on the actual build. Personalise the voice before submitting.

## What I set out to build

A three-tier vehicle-inspection-report marketplace (React / FastAPI / relational
DB) with search, dynamic pricing, a rule-based score, paid unlocking of reports,
and an admin panel — as described in the SRS and Technical Design.

## Trade-offs that actually emerged (vs. what the Architecture assumed)

- **"Stateless cloud" broke my storage assumption.** The design stored PDFs on the
  local filesystem. That works on my machine but not on a cloud host, where the disk
  is wiped on every deploy. I had to introduce an S3-compatible storage backend
  (Cloudflare R2). The upside: I had already hidden storage behind a small `Storage`
  protocol, so swapping it was one class + one env var — a real payoff from designing
  to an interface rather than to the filesystem.

- **MySQL locally, Postgres in the cloud.** I designed against MySQL, but the free
  hosting tier offered managed Postgres. SQLAlchemy absorbed most of the change
  (driver + URL), but the gap between "ORM-portable" and "actually runs" was real:
  Postgres needed the `postgres://`→`postgresql://` fix, and Neon's serverless habit
  of dropping idle connections forced me to add `pool_pre_ping` to stop random
  "SSL connection closed" errors. Portability is not free — it's cheap *if* you let
  the ORM do the talking and avoid DB-specific SQL.

- **Dependency/version pain dominated deployment.** The host defaulted to Python 3.14
  (no pre-built `pydantic-core` wheel → build failure) and a modern `bcrypt` that
  silently broke `passlib`. Pinning `python 3.11` and `bcrypt 3.2.2` fixed it. Lesson:
  pin runtime and crypto versions *before* the first deploy, not after three failures.

- **Soft delete over hard delete.** "Delete" intuitively means "gone," but reports can
  have purchases (paid access) behind foreign keys. I chose soft-delete (disable) to
  preserve purchase history and integrity — a deliberate trade of "true delete" UX for
  data safety.

- **Tests caught what clicking didn't.** The happy path looked fine in the browser, but
  the first integration test exposed a real bug: the uploader-credit calculation
  multiplied a `Decimal` by a `float` and raised `TypeError` on *every* purchase. Manual
  testing missed it because I never completed a purchase end-to-end. This single test
  justified the whole suite.

- **Rule-based scoring instead of ML.** I'd imagined "smart" scoring. In practice a
  transparent keyword rule engine was faster to build, deterministic, and easy to
  explain/defend — ML would have been over-engineering for the available data.

## What I would do differently

- Set up env-based config, Postgres, and the storage abstraction **from day one**
  instead of retrofitting them for deployment.
- Use a migration tool (Alembic) from the start, rather than `create_all` plus the one
  manual `ALTER` I needed when a column was added to an existing table.
- Pin Python and key dependency versions up front to avoid the deploy-time surprises.
- Write the critical-path integration test earlier — it would have caught the purchase
  bug long before deployment.
