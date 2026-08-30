"""Cloudflare R2 storage (S3-compatible) via boto3.

Downloads assets/avatar by key and uploads the final mp4 + thumbnail. Never
logs signed URLs or credentials.
"""

from __future__ import annotations

import os
from typing import Optional

from .logging_utils import get_logger
from .settings import Settings

log = get_logger("congen.render.storage")


class Storage:
    def __init__(self, settings: Settings):
        import boto3  # lazy import
        from botocore.config import Config  # lazy import

        self._bucket = settings.r2_bucket
        self._client = boto3.client(
            "s3",
            endpoint_url=settings.r2_endpoint,
            aws_access_key_id=settings.r2_access_key_id,
            aws_secret_access_key=settings.r2_secret_access_key,
            config=Config(signature_version="s3v4", retries={"max_attempts": 3}),
            region_name="auto",
        )

    def download(self, key: str, dest: str) -> str:
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        self._client.download_file(self._bucket, key, dest)
        log.info("downloaded key -> %s", os.path.basename(dest))
        return dest

    def upload(self, path: str, key: str, content_type: Optional[str] = None) -> str:
        extra = {"ContentType": content_type} if content_type else None
        self._client.upload_file(path, self._bucket, key,
                                 ExtraArgs=extra if extra else None)
        log.info("uploaded %s -> key", os.path.basename(path))
        return key


class NullStorage:
    """No-op storage for --dry-run and tests."""

    def download(self, key: str, dest: str) -> str:
        return dest

    def upload(self, path: str, key: str, content_type: Optional[str] = None) -> str:
        return key
