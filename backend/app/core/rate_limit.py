"""Fixed-window rate limiting with in-memory and Redis backends.

The in-memory backend is suitable for a single process (development, tests).
Multi-worker / multi-instance deployments must use the Redis backend so limits
are shared across processes.
"""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

from fastapi import Request

from app.core.config import get_settings
from app.core.errors import RateLimitedError


@dataclass(frozen=True)
class RateLimitResult:
    allowed: bool
    remaining: int
    retry_after_seconds: int


class RateLimiterBackend(Protocol):
    def hit(self, key: str, limit: int, window_seconds: int) -> RateLimitResult: ...

    def reset(self) -> None: ...


class MemoryRateLimiter:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._windows: dict[str, tuple[int, int]] = {}  # key -> (window_start, count)
        self._last_sweep = 0.0

    def hit(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        now = time.time()
        window_start = int(now // window_seconds) * window_seconds
        with self._lock:
            self._sweep(now)
            bucket_key = f"{key}:{window_seconds}"
            start, count = self._windows.get(bucket_key, (window_start, 0))
            if start != window_start:
                start, count = window_start, 0
            count += 1
            self._windows[bucket_key] = (start, count)
        retry_after = max(1, int(start + window_seconds - now))
        return RateLimitResult(count <= limit, max(0, limit - count), retry_after)

    def _sweep(self, now: float) -> None:
        if now - self._last_sweep < 60:
            return
        self._last_sweep = now
        stale = [k for k, (start, _) in self._windows.items() if start + int(k.rsplit(":", 1)[1]) < now]
        for k in stale:
            del self._windows[k]

    def reset(self) -> None:
        with self._lock:
            self._windows.clear()


class RedisRateLimiter:
    def __init__(self, url: str) -> None:
        import redis  # imported lazily so the dependency is optional at runtime

        self._redis = redis.Redis.from_url(url)

    def hit(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        now = time.time()
        window_start = int(now // window_seconds) * window_seconds
        redis_key = f"bvp:rl:{key}:{window_seconds}:{window_start}"
        pipe = self._redis.pipeline()
        pipe.incr(redis_key)
        pipe.expire(redis_key, window_seconds + 1)
        count, _ = pipe.execute()
        retry_after = max(1, int(window_start + window_seconds - now))
        return RateLimitResult(int(count) <= limit, max(0, limit - int(count)), retry_after)

    def reset(self) -> None:  # pragma: no cover - used only in tests with memory backend
        for k in self._redis.scan_iter("bvp:rl:*"):
            self._redis.delete(k)


@lru_cache
def get_rate_limiter() -> RateLimiterBackend:
    settings = get_settings()
    if settings.rate_limit_backend == "redis":
        if not settings.redis_url:
            raise RuntimeError("REDIS_URL is required for the redis rate-limit backend")
        return RedisRateLimiter(settings.redis_url)
    return MemoryRateLimiter()


def client_ip(request: Request) -> str:
    # Uvicorn/Gunicorn run with --proxy-headers behind Nginx, so request.client
    # already reflects X-Forwarded-For from the trusted proxy only.
    return request.client.host if request.client else "unknown"


def rate_limit(scope: str, *, limit: int, window_seconds: int) -> Callable[[Request], None]:
    """FastAPI dependency factory limiting requests per client IP."""

    def dependency(request: Request) -> None:
        enforce_rate_limit(f"{scope}:ip:{client_ip(request)}", limit=limit, window_seconds=window_seconds)

    return dependency


def enforce_rate_limit(key: str, *, limit: int, window_seconds: int) -> None:
    if not get_settings().rate_limit_enabled:
        return
    result = get_rate_limiter().hit(key, limit, window_seconds)
    if not result.allowed:
        raise RateLimitedError(retry_after_seconds=result.retry_after_seconds)
