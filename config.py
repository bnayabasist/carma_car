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

# ── Authentication / JWT ────────────────────────────────────────────────────
# Placeholder default — set a strong SECRET_KEY via .env / host env in real use.
SECRET_KEY: str = os.getenv("SECRET_KEY", "dev-insecure-secret-change-me")
ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
