"""
File storage abstraction for CarMa report PDFs.

The route layer talks only to the `storage` instance and the `Storage`
protocol below — never to the filesystem directly.

Backend is selected by the STORAGE_BACKEND environment variable:
  "local"  (default) — files written to ./uploads/ on disk
  "s3"               — objects written to AWS S3 or any S3-compatible store
                       (Cloudflare R2, MinIO, etc.)

To move to a new backend add a class that satisfies the Storage protocol and
assign it to `storage`; nothing else needs to change.
"""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import BinaryIO, Iterator, Optional, Protocol

from config import (
    R2_ACCESS_KEY_ID,
    R2_ACCOUNT_ID,
    R2_BUCKET_NAME,
    R2_SECRET_ACCESS_KEY,
    STORAGE_BACKEND,
)

# 10 MB ceiling — inspection PDFs are small; this blocks abuse.
MAX_PDF_BYTES = 10 * 1024 * 1024


class StorageError(Exception):
    """Raised for invalid uploads or missing files."""


def validate_pdf(data: bytes, content_type: Optional[str]) -> None:
    """Reject anything that is not a small, real PDF.
    Magic-byte check is the real gate — content_type from the client can be spoofed."""
    if not data:
        raise StorageError("Empty file")
    if len(data) > MAX_PDF_BYTES:
        raise StorageError("File too large (max 10 MB)")
    if not data.startswith(b"%PDF-"):
        raise StorageError("File is not a valid PDF")


class Storage(Protocol):
    def save(self, data: bytes, *, suffix: str = ".pdf") -> str: ...
    def open(self, key: str) -> BinaryIO: ...
    def delete(self, key: str) -> None: ...


# ── Local disk (development / Fly.io volume) ──────────────────────────────────

class LocalDiskStorage:
    """Stores files under a local directory, keyed by a random filename."""

    def __init__(self, base_dir: str = "uploads") -> None:
        self.base = Path(base_dir)
        self.base.mkdir(parents=True, exist_ok=True)

    def save(self, data: bytes, *, suffix: str = ".pdf") -> str:
        key = f"{uuid.uuid4().hex}{suffix}"
        (self.base / key).write_bytes(data)
        return key

    def open(self, key: str) -> BinaryIO:
        path = self._safe_path(key)
        if not path.exists():
            raise StorageError("File not found")
        return path.open("rb")

    def delete(self, key: str) -> None:
        self._safe_path(key).unlink(missing_ok=True)

    def _safe_path(self, key: str) -> Path:
        # Strip any directory components — defends against path traversal (../).
        return self.base / Path(key).name


# ── S3-compatible cloud storage (AWS S3 / Cloudflare R2 / MinIO) ──────────────

class S3Storage:
    """
    Stores files in an S3-compatible bucket.

    Works with:
      • AWS S3              — leave endpoint_url unset (default)
      • Cloudflare R2       — endpoint_url = https://<ACCOUNT_ID>.r2.cloudflarestorage.com
      • MinIO / other S3    — set endpoint_url accordingly

    Required env vars (all sourced from config.py):
      R2_ACCOUNT_ID         — Cloudflare Account ID (used to build the endpoint)
      R2_ACCESS_KEY_ID      — API token Access Key ID
      R2_SECRET_ACCESS_KEY  — API token Secret Access Key
      R2_BUCKET_NAME        — target bucket name
    """

    def __init__(self) -> None:
        try:
            import boto3
            from botocore.config import Config
        except ImportError as exc:
            raise RuntimeError("boto3 is required for S3 storage. Run: pip install boto3") from exc

        if not all([R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME]):
            raise RuntimeError(
                "S3 storage requires R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, "
                "R2_SECRET_ACCESS_KEY and R2_BUCKET_NAME env vars."
            )

        self.bucket = R2_BUCKET_NAME
        self.client = boto3.client(
            "s3",
            endpoint_url=f"https://{R2_ACCOUNT_ID}.r2.cloudflarestorage.com",
            aws_access_key_id=R2_ACCESS_KEY_ID,
            aws_secret_access_key=R2_SECRET_ACCESS_KEY,
            config=Config(signature_version="s3v4"),
            region_name="auto",
        )

    def save(self, data: bytes, *, suffix: str = ".pdf") -> str:
        key = f"{uuid.uuid4().hex}{suffix}"
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType="application/pdf")
        return key

    def open(self, key: str) -> Iterator[bytes]:
        try:
            response = self.client.get_object(Bucket=self.bucket, Key=key)
            return response["Body"]  # botocore StreamingBody — iterable by FastAPI
        except Exception as exc:
            raise StorageError(f"File not found: {key}") from exc

    def delete(self, key: str) -> None:
        try:
            self.client.delete_object(Bucket=self.bucket, Key=key)
        except Exception:
            pass  # best-effort delete


# ── Active backend (selected by STORAGE_BACKEND env var) ─────────────────────

def _make_storage() -> Storage:
    if STORAGE_BACKEND == "s3":
        return S3Storage()
    return LocalDiskStorage()


storage: Storage = _make_storage()
