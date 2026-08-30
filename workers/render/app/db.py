"""Postgres updates to the `render_jobs` table (psycopg).

Uses parameterized queries only. Column names match prisma @@map/field names:
  stage, stageProgress, message, outputKey, thumbnailKey, qualityReport,
  error, status.
"""

from __future__ import annotations

import json
from typing import Any, Optional

from .logging_utils import get_logger

log = get_logger("congen.render.db")

# Prisma maps the model to the "render_jobs" table but keeps camelCase COLUMN
# names (quoted). We quote every identifier accordingly.
_TABLE = '"render_jobs"'


class Db:
    def __init__(self, dsn: str):
        import psycopg  # lazy import

        self._psycopg = psycopg
        self._conn = psycopg.connect(dsn, autocommit=True)

    def _update(self, job_id: str, fields: dict) -> None:
        if not fields:
            return
        cols = list(fields.keys())
        assignments = ", ".join(f'"{c}" = %s' for c in cols)
        assignments += ', "updatedAt" = now()'
        values = [fields[c] for c in cols]
        values.append(job_id)
        sql = f'UPDATE {_TABLE} SET {assignments} WHERE "id" = %s'
        with self._conn.cursor() as cur:
            cur.execute(sql, values)

    def set_stage(self, job_id: str, stage: str, progress: float = 0.0,
                  message: Optional[str] = None) -> None:
        fields: dict = {"stage": stage, "stageProgress": float(progress),
                        "status": "processing"}
        if message is not None:
            fields["message"] = message
        self._update(job_id, fields)

    def set_done(self, job_id: str, output_key: str,
                 thumbnail_key: Optional[str], quality_report: Any) -> None:
        self._update(job_id, {
            "status": "completed",
            "stage": "done",
            "stageProgress": 1.0,
            "outputKey": output_key,
            "thumbnailKey": thumbnail_key,
            "qualityReport": self._json(quality_report),
            "error": None,
        })

    def set_failed(self, job_id: str, error: str) -> None:
        self._update(job_id, {"status": "failed", "error": error[:2000]})

    def _json(self, value: Any):
        if value is None:
            return None
        from psycopg.types.json import Jsonb  # lazy

        return Jsonb(value)

    def close(self) -> None:
        try:
            self._conn.close()
        except Exception:  # pragma: no cover
            pass


class NullDb:
    """No-op DB used for --dry-run and tests (logs stage transitions)."""

    def set_stage(self, job_id: str, stage: str, progress: float = 0.0,
                  message: Optional[str] = None) -> None:
        log.info("[stage] %s %.0f%% %s", stage, progress * 100, message or "")

    def set_done(self, job_id: str, output_key: str,
                 thumbnail_key: Optional[str], quality_report: Any) -> None:
        log.info("[done] output=%s", output_key)

    def set_failed(self, job_id: str, error: str) -> None:
        log.info("[failed] %s", error)

    def close(self) -> None:
        pass
