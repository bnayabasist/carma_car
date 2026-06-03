"""
File storage abstraction for CarMa report PDFs.

The route layer talks only to the `storage` instance and the `Storage`
protocol below — never to the filesystem directly. To move to cloud storage
(e.g. AWS S3) later, implement a new class with the same three methods and
assign it to `storage`; nothing else has to change.
"""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import BinaryIO, Optional, Protocol

# 10 MB ceiling — inspection PDFs are small; this blocks abuse.
MAX_PDF_BYTES = 10 * 1024 * 1024


class StorageError(Exception):
    """Raised for invalid uploads or missing files."""


def validate_pdf(data: bytes, content_type: Optional[str]) -> None:
    """Reject anything that is not a small, real PDF. Magic-byte check is the
    real gate — content_type from the client can be spoofed."""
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


# Swap this single line for an S3-backed Storage to move to the cloud.
storage: Storage = LocalDiskStorage()
