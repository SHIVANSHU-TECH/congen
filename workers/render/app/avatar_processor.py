"""Stage: processing_avatar.

Downloads the HeyGen avatar clip (if any) by R2 key and registers it as the
voice/host source. The avatar's audio track is the narration/VO for the whole
reel (it plays under b-roll scenes too).
"""

from __future__ import annotations

import os

from .context import RenderContext
from .ffmpeg import sanitize_filename
from .logging_utils import get_logger

log = get_logger("congen.render.avatar")


def run(ctx: RenderContext, storage=None) -> None:
    key = ctx.payload.avatarKey
    if not key:
        log.info("no avatar key; reel will have no host/VO track")
        return

    dest = ctx.path("avatar", sanitize_filename(os.path.basename(key)) or "avatar.mp4")
    os.makedirs(os.path.dirname(dest), exist_ok=True)

    if ctx.dry_run:
        # Reference a deterministic local path without touching the network.
        ctx.avatar_path = dest
        log.info("[dry-run] avatar would download to %s", os.path.basename(dest))
        return

    if storage is None:
        raise RuntimeError("avatar_processor requires storage in live mode")
    storage.download(key, dest)
    ctx.avatar_path = dest
    log.info("avatar ready: %s", os.path.basename(dest))
