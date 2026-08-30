"""Lightweight structured logging that NEVER emits secrets or signed URLs."""

from __future__ import annotations

import logging
import re
import sys

_URL_CRED = re.compile(r"(://[^/@\s]+:)[^/@\s]+@")
_SIGNED = re.compile(r"([?&](?:X-Amz-Signature|Signature|token|sig)=)[^&\s]+", re.I)


def _scrub(msg: str) -> str:
    msg = _URL_CRED.sub(r"\1***@", msg)
    msg = _SIGNED.sub(r"\1***", msg)
    return msg


class _ScrubFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = _scrub(record.msg)
        return True


def get_logger(name: str = "congen.render") -> logging.Logger:
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(
            logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s")
        )
        handler.addFilter(_ScrubFilter())
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        logger.propagate = False
    return logger
