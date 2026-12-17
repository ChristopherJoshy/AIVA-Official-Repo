from __future__ import annotations

import hashlib
import json
import secrets
import sqlite3
import time
import uuid
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

_LAST_SEEN_INTERVAL_SECONDS = 10


def _controller_permissions(permissions: Iterable[str]) -> frozenset[str]:
    """Exclude the retired management permission, including on records from older agents."""
    return frozenset(permissions) - {"pair.manage"}


@dataclass(frozen=True)
class Principal:
    device_id: str
    name: str
    permissions: frozenset[str]
    created_at: float


class DeviceStore:
    """Small SQLite store for individually revocable controller credentials."""

    def __init__(self, database_path: Path, session_ttl_seconds: int) -> None:
        self.database_path = database_path
        self.session_ttl_seconds = session_ttl_seconds

    def initialize(self) -> None:
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS controllers (
                    device_id TEXT PRIMARY KEY,
                    display_name TEXT NOT NULL,
                    token_hash TEXT NOT NULL UNIQUE,
                    permissions_json TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    last_seen_at REAL NOT NULL,
                    expires_at REAL NOT NULL,
                    revoked_at REAL
                )
                """
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_controllers_active ON controllers(revoked_at, expires_at)"
            )

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        connection = sqlite3.connect(self.database_path, timeout=5)
        try:
            connection.row_factory = sqlite3.Row
            with connection:
                yield connection
        finally:
            connection.close()

    def create_controller(self, name: str, permissions: set[str]) -> tuple[Principal, str]:
        device_id = str(uuid.uuid4())
        token = secrets.token_urlsafe(32)
        now = time.time()
        scopes = _controller_permissions(permissions)
        principal = Principal(device_id, name.strip(), scopes, now)
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        with self._connect() as connection:
            connection.execute(
                """
                INSERT INTO controllers
                    (device_id, display_name, token_hash, permissions_json,
                     created_at, last_seen_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    device_id,
                    principal.name,
                    token_hash,
                    json.dumps(sorted(scopes)),
                    now,
                    now,
                    now + self.session_ttl_seconds,
                ),
            )
        return principal, token

    def authenticate(self, token: str) -> Principal | None:
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        now = time.time()
        with self._connect() as connection:
            row = connection.execute(
                """
                SELECT device_id, display_name, permissions_json, created_at
                FROM controllers
                WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?
                """,
                (token_hash, now),
            ).fetchone()
            if row is None:
                return None
            connection.execute(
                "UPDATE controllers SET last_seen_at = ? WHERE device_id = ? AND last_seen_at <= ?",
                (now, row["device_id"], now - _LAST_SEEN_INTERVAL_SECONDS),
            )
        return Principal(
            device_id=row["device_id"],
            name=row["display_name"],
            permissions=_controller_permissions(json.loads(row["permissions_json"])),
            created_at=float(row["created_at"]),
        )

    def revoke(self, device_id: str) -> bool:
        with self._connect() as connection:
            cursor = connection.execute(
                "UPDATE controllers SET revoked_at = ? WHERE device_id = ? AND revoked_at IS NULL",
                (time.time(), device_id),
            )
            return cursor.rowcount > 0

    def list_controllers(self) -> list[dict[str, object]]:
        now = time.time()
        with self._connect() as connection:
            rows = connection.execute(
                """
                SELECT device_id, display_name, permissions_json, created_at, last_seen_at
                FROM controllers
                WHERE revoked_at IS NULL AND expires_at > ?
                ORDER BY created_at DESC
                """,
                (now,),
            ).fetchall()
        return [
            {
                "id": row["device_id"],
                "name": row["display_name"],
                "permissions": sorted(_controller_permissions(json.loads(row["permissions_json"]))),
                "paired_at": float(row["created_at"]),
                "last_seen_at": float(row["last_seen_at"]),
            }
            for row in rows
        ]
