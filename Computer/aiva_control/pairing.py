from __future__ import annotations

import secrets
import threading
import time


class PairingManager:
    """One-use, short-lived local approval code with per-IP attempt throttling."""

    def __init__(self, ttl_seconds: int = 300, max_attempts: int = 5) -> None:
        self.ttl_seconds = ttl_seconds
        self.max_attempts = max_attempts
        self._lock = threading.Lock()
        self._code: str | None = None
        self._expires_at = 0.0
        self._attempts: dict[str, tuple[int, float]] = {}

    @property
    def code(self) -> str | None:
        with self._lock:
            return self._code if self._expires_at > time.monotonic() else None

    def rotate(self) -> str:
        code = f"{secrets.randbelow(100_000_000):08d}"
        with self._lock:
            self._code = code
            self._expires_at = time.monotonic() + self.ttl_seconds
            self._attempts.clear()
        return code

    def consume(self, code: str, remote_ip: str) -> str:
        now = time.monotonic()
        with self._lock:
            attempts, reset_at = self._attempts.get(remote_ip, (0, now + self.ttl_seconds))
            if attempts >= self.max_attempts and reset_at > now:
                raise PermissionError("Too many pairing attempts. Wait before trying again.")
            if self._code is None or self._expires_at <= now:
                raise TimeoutError("The pairing code has expired. Ask the Windows user for a new code.")
            if not secrets.compare_digest(code, self._code):
                self._attempts[remote_ip] = (attempts + 1, reset_at)
                raise ValueError("Pairing code is incorrect.")
            accepted = self._code
            self._code = None
            self._expires_at = 0.0
            self._attempts.pop(remote_ip, None)
            return accepted
