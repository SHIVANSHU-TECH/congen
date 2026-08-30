"""Stage: building_scenes.

Resolves each scene's final layout + motion, runs (safe) face detection to pick
the caption context, and sets the Ken Burns direction (alternating in/out by
scene index).
"""

from __future__ import annotations

from .context import RenderContext, SceneSpec
from .faces import get_face_detector, has_face
from .logging_utils import get_logger

log = get_logger("congen.render.scenes")


def _resolve_layout(spec: SceneSpec) -> str:
    layout = spec.scene.layout
    if layout != "auto":
        return layout
    vt = spec.scene.visual_type
    if vt == "host":
        return "host"
    if vt == "split":
        return "split"
    return "broll"


def _caption_context(spec: SceneSpec) -> str:
    if spec.layout == "host" or spec.scene.visual_type == "host":
        return "host"
    if spec.has_face:
        return "broll_with_face"
    return "broll_no_face"


def run(ctx: RenderContext) -> None:
    detector = get_face_detector()

    for spec in ctx.scenes:
        spec.visual_type = spec.scene.visual_type
        spec.layout = _resolve_layout(spec)
        # Alternate push-in / push-out by index (v7 behaviour).
        spec.motion_direction = "in" if spec.index % 2 == 0 else "out"

        # Face detection: host scenes always have the avatar face; b-roll uses
        # the safe detector (never raises). In dry-run we skip probing files.
        if spec.layout == "host":
            spec.has_face = True
        elif spec.asset_path and not ctx.dry_run:
            spec.has_face = has_face(spec.asset_path, detector)
        else:
            spec.has_face = False

        spec.caption_context = _caption_context(spec)

    log.info(
        "resolved %d scenes (layouts: %s)",
        len(ctx.scenes),
        ",".join(s.layout for s in ctx.scenes),
    )
