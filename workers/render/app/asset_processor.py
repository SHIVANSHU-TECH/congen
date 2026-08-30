"""Stage: processing_assets.

Downloads each scene's b-roll asset by R2 key and probes it to decide
orientation (portrait/landscape/square) and whether it is a still image
(-> Ken Burns) or a video clip. Landscape clips get blur-padded later, never
center-cropped.
"""

from __future__ import annotations

import os

from .context import RenderContext, SceneSpec
from .ffmpeg import ffprobe_json, sanitize_filename
from .logging_utils import get_logger

log = get_logger("congen.render.assets")

_IMAGE_TYPES = {"broll_image", "generated_image", "graphic"}


def _orientation(w: int, h: int) -> str:
    if w > h:
        return "landscape"
    if h > w:
        return "portrait"
    return "square"


def _probe(ctx: RenderContext, path: str, spec: SceneSpec) -> None:
    try:
        info = ffprobe_json(ctx.settings.ffprobe_path, path)
        streams = info.get("streams", [])
        vstream = next((s for s in streams if s.get("codec_type") == "video"), None)
        if vstream:
            w = int(vstream.get("width", 1080))
            h = int(vstream.get("height", 1920))
            spec.asset_orientation = _orientation(w, h)
            # A single-frame or image codec -> treat as still.
            codec = vstream.get("codec_name", "")
            spec.asset_is_image = codec in {"mjpeg", "png", "bmp", "gif"} or (
                vstream.get("nb_frames") in ("1", 1)
            )
    except Exception as exc:  # pragma: no cover - probe is best-effort
        log.info("probe failed for scene %d (%s); using defaults", spec.index, exc)


def run(ctx: RenderContext, storage=None) -> None:
    keys_by_scene = ctx.payload.assetKeysByScene

    for spec in ctx.scenes:
        spec.asset_is_image = spec.scene.visual_type in _IMAGE_TYPES
        if spec.scene.visual_type == "host":
            continue  # host scenes use the avatar, not a b-roll asset

        keys = keys_by_scene.get(str(spec.scene.id)) or keys_by_scene.get(spec.scene.id)
        if not keys:
            log.info("scene %d has no asset key; will fall back to host/graphic",
                     spec.scene.id)
            continue

        key = keys[0]
        dest = ctx.path(
            "assets", f"scene{spec.scene.id}_{sanitize_filename(os.path.basename(key))}"
        )
        os.makedirs(os.path.dirname(dest), exist_ok=True)

        if ctx.dry_run:
            spec.asset_path = dest
            # Assume landscape video for b-roll in dry-run so the blur-pad path
            # is exercised; images stay images.
            spec.asset_orientation = "portrait" if spec.asset_is_image else "landscape"
            continue

        if storage is None:
            raise RuntimeError("asset_processor requires storage in live mode")
        storage.download(key, dest)
        spec.asset_path = dest
        _probe(ctx, dest, spec)

    log.info("assets ready for %d scenes", len(ctx.scenes))
