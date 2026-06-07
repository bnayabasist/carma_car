"""
Shared pytest fixtures.

The `client` fixture wires the FastAPI app to a fresh in-memory SQLite database
(so tests never touch MySQL/Neon) and replaces file storage with an in-memory
fake (so tests never touch disk or the network).

NOTE: TestClient is intentionally NOT used as a context manager — that would
trigger the app's lifespan, which runs create_all() against the real engine.
We create the schema ourselves on the SQLite engine instead.
"""
import io

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import Models
import routes
from database import get_db
from file_storage import StorageError
from main import app


class _FakeStorage:
    """In-memory Storage implementation for tests."""

    def __init__(self):
        self._files = {}
        self._n = 0

    def save(self, data, *, suffix=".pdf"):
        self._n += 1
        key = f"test{self._n}{suffix}"
        self._files[key] = data
        return key

    def open(self, key):
        if key not in self._files:
            raise StorageError("not found")
        return io.BytesIO(self._files[key])

    def delete(self, key):
        self._files.pop(key, None)


@pytest.fixture
def client(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,  # one shared connection → in-memory DB persists across sessions
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Models.Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(routes, "storage", _FakeStorage())

    test_client = TestClient(app)          # no "with" → lifespan (real DB) is skipped
    test_client.SessionLocal = TestingSession  # exposed for tests needing direct DB access

    yield test_client

    app.dependency_overrides.clear()
    Models.Base.metadata.drop_all(bind=engine)
