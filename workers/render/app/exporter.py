"""Stage: encoding (export half) + thumbnail.

Sets the frozen encode args (libx264 slow, CRF 18, maxrate/bufsize caps,
yuv420p, +faststart, AAC 192k @48k), then either runs FFmpeg (live) or records
the argument list (--dry-run).
"""

from __future__ import annotations

import os
from typing import List

from .compositor import build_command
from .constants import VIDEO
from .context import RenderContext
from .ffmpeg import FFmpegCommand
from .logging_utils import get_logger

log = get_logger("congen.render.exporter")


def encode_args() -> List[str]:
    return [
        "-c:v", VIDEO["video_codec"],
        "-preset", VIDEO["preset"],
        "-crf", str(VIDEO["crf"]),
        "-maxrate", f"{VIDEO['maxrate_kbps']}k",
        "-bufsize", f"{VIDEO['bufsize_kbps']}k",
        "-pix_fmt", VIDEO["pixel_format"],
        "-r", str(VIDEO["fps"]),
        "-c:a", VIDEO["audio_codec"],
        "-b:a", f"{VIDEO['audio_bitrate_kbps']}k",
        "-ar", str(VIDEO["audio_sample_rate"]),
        "-movflags", "+faststart" if VIDEO["faststart"] else "-faststart",
    ]


def build(ctx: RenderContext) -> FFmpegCommand:
    out = ctx.path("output", "reel.mp4")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    ctx.output_path = out
    cmd = build_command(ctx, out)
    cmd.output_args = encode_args()
    ctx.ffmpeg_args = cmd.build()
    return cmd


def run(ctx: RenderContext) -> None:
    cmd = build(ctx)
    if ctx.dry_run:
        log.info("[dry-run] built FFmpeg command (%d inputs)", len(cmd.inputs))
        return
    cmd.run(timeout=60 * 30)
    _thumbnail(ctx)
    log.info("encoded reel: %s", ctx.output_path)


def _thumbnail(ctx: RenderContext) -> None:
    thumb = ctx.path("output", "thumb.jpg")
    grab = FFmpegCommand(ffmpeg_path=ctx.settings.ffmpeg_path)
    grab.add_input(ctx.output_path, ["-ss", "1"])
    grab.output_args = ["-frames:v", "1", "-q:v", "3"]
    grab.output_path = thumb
    try:
        grab.run(timeout=60)
        ctx.thumbnail_path = thumb
    except Exception as exc:  # pragma: no cover - non-fatal
        log.info("thumbnail generation failed (non-fatal): %s", exc)
