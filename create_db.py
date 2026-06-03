"""
One-off database bootstrap: create the `carma_db` database (if missing) and
all tables from the SQLAlchemy models.

The connection string is taken from the central config (env / .env) — no
credentials are hard-coded here.
"""
from sqlalchemy import create_engine, text

from config import DATABASE_URL
from Models import Base

# DATABASE_URL points at a specific database (".../carma_db"). To CREATE that
# database we must first connect to the server without a database name.
_server_url, _, _db_name = DATABASE_URL.rpartition("/")
_db_name = _db_name or "carma_db"


def init_db():
    print(f"⏳ Ensuring database '{_db_name}' exists...")
    server_engine = create_engine(f"{_server_url}/", echo=False)
    with server_engine.connect() as conn:
        conn.execute(
            text(
                f"CREATE DATABASE IF NOT EXISTS {_db_name} "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
        )

    print("⏳ Creating tables (users, vehicles, inspection_reports, purchases, repair_proofs)...")
    db_engine = create_engine(DATABASE_URL, echo=False)
    Base.metadata.create_all(bind=db_engine)
    print("✅ Database is ready.")


if __name__ == "__main__":
    init_db()
