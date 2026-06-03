"""
Central application configuration.

Values are read from environment variables, optionally loaded from a local
``.env`` file (git-ignored). NO real secrets live in this file — only safe
placeholder defaults. Real values come from:
  • local development: a ``.env`` file (see ``.env.example``)
  • cloud/production:  environment variables set by the host
"""
import os

try:
    from dotenv import load_dotenv
    load_dotenv()  # loads .env into os.environ if the file exists
except ImportError:
    # python-dotenv is optional; in production the host sets env vars directly.
    pass


# ── Database ────────────────────────────────────────────────────────────────
# Placeholder default — the real connection string is provided via .env / host.
DATABASE_URL: str = os.getenv(
    "DATABASE_URL",
    "mysql+pymysql://root:password@localhost:3306/carma_db",
)

# Render (and some other hosts) provide "postgres://" — SQLAlchemy requires
# "postgresql://". Fix silently so both local MySQL and cloud Postgres work.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

# ── Authentication / JWT ────────────────────────────────────────────────────
# Placeholder — set a long random SECRET_KEY via .env / host env vars.
SECRET_KEY: str = os.getenv("SECRET_KEY", "dev-insecure-secret-change-me")
ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

# ── File storage ────────────────────────────────────────────────────────────
# "local"  → LocalDiskStorage (development / Fly.io volume)
# "s3"     → S3Storage using Cloudflare R2 (or AWS S3 / any S3-compatible)
STORAGE_BACKEND: str = os.getenv("STORAGE_BACKEND", "local")

# Cloudflare R2 / AWS S3 credentials (only needed when STORAGE_BACKEND=s3)
R2_ACCOUNT_ID: str = os.getenv("R2_ACCOUNT_ID", "")
R2_ACCESS_KEY_ID: str = os.getenv("R2_ACCESS_KEY_ID", "")
R2_SECRET_ACCESS_KEY: str = os.getenv("R2_SECRET_ACCESS_KEY", "")
R2_BUCKET_NAME: str = os.getenv("R2_BUCKET_NAME", "carma-pdfs")
