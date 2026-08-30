"""Environment-driven worker settings.

Never logs secrets. `from_env()` reads the same variables documented in
`.env.example` (REDIS_URL, DATABASE_URL, R2_*, FFMPEG_PATH, FFPROBE_PATH,
RENDER_CONCURRENCY).
"""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    redis_url: str
    database_url: str
    queue_name: str

    r2_account_id: str
    r2_access_key_id: str
    r2_secret_access_key: str
    r2_bucket: str
    r2_endpoint: str

    ffmpeg_path: str
    ffprobe_path: str
    render_concurrency: int

    @staticmethod
    def from_env() -> "Settings":
        def _get(key: str, default: str = "") -> str:
            return os.environ.get(key, default) or default

        ffmpeg = _get("FFMPEG_PATH") or "ffmpeg"
        ffprobe = _get("FFPROBE_PATH") or "ffprobe"

        try:
            concurrency = int(_get("RENDER_CONCURRENCY", "1"))
        except ValueError:
            concurrency = 1
        concurrency = max(1, concurrency)

        return Settings(
            redis_url=_get("REDIS_URL", "redis://localhost:6379"),
            database_url=_get("DATABASE_URL"),
            queue_name=_get("RENDER_QUEUE_NAME", "render"),
            r2_account_id=_get("R2_ACCOUNT_ID"),
            r2_access_key_id=_get("R2_ACCESS_KEY_ID"),
            r2_secret_access_key=_get("R2_SECRET_ACCESS_KEY"),
            r2_bucket=_get("R2_BUCKET_NAME", "congen-media"),
            r2_endpoint=_get("R2_ENDPOINT"),
            ffmpeg_path=ffmpeg,
            ffprobe_path=ffprobe,
            render_concurrency=concurrency,
        )

    def redacted(self) -> dict:
        """A log-safe view — never expose credentials."""
        def _mask(v: str) -> str:
            return "***" if v else ""

        return {
            "redis_url": self.redis_url.split("@")[-1] if self.redis_url else "",
            "queue_name": self.queue_name,
            "r2_bucket": self.r2_bucket,
            "r2_endpoint": self.r2_endpoint,
            "r2_access_key_id": _mask(self.r2_access_key_id),
            "r2_secret_access_key": _mask(self.r2_secret_access_key),
            "database_url": _mask(self.database_url),
            "ffmpeg_path": self.ffmpeg_path,
            "ffprobe_path": self.ffprobe_path,
            "render_concurrency": self.render_concurrency,
        }
