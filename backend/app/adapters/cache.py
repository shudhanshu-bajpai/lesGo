from __future__ import annotations

import threading
import time
from typing import Any


class TTLCache:
    """Thread-safe in-memory TTL cache with hit/miss telemetry for travel provider quotes."""

    def __init__(self, default_ttl_seconds: int = 600) -> None:
        self.default_ttl_seconds = max(5, default_ttl_seconds)
        self._store: dict[str, tuple[float, Any]] = {}
        self._lock = threading.Lock()
        self._hits = 0
        self._misses = 0

    def get(self, key: str) -> Any | None:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                self._misses += 1
                return None
            expires_at, value = entry
            if now >= expires_at:
                self._store.pop(key, None)
                self._misses += 1
                return None
            self._hits += 1
            return value

    def set(self, key: str, value: Any, ttl_seconds: int | None = None) -> None:
        ttl = ttl_seconds if ttl_seconds is not None else self.default_ttl_seconds
        with self._lock:
            self._store[key] = (time.monotonic() + max(1, ttl), value)

    def clear(self) -> int:
        with self._lock:
            count = len(self._store)
            self._store.clear()
            return count

    def stats(self) -> dict[str, Any]:
        now = time.monotonic()
        with self._lock:
            expired = [k for k, (exp, _) in self._store.items() if now >= exp]
            for k in expired:
                self._store.pop(k, None)
            total = self._hits + self._misses
            hit_rate = round((self._hits / total) * 100, 1) if total else 0.0
            return {
                "hits": self._hits,
                "misses": self._misses,
                "hit_rate_pct": hit_rate,
                "entries": len(self._store),
                "ttl_seconds": self.default_ttl_seconds,
            }
