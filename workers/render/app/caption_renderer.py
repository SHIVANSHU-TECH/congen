"""Stage: rendering_captions.

Computes caption wrapping + auto-shrink and (in live mode) renders a PIL pill
PNG per scene. In --dry-run we compute layout with a heuristic measurer and
reserve a deterministic PNG path without writing a file, so the FFmpeg command
still assembles.
"""

from __future__ import annotations

import os

from .captions.layout import fit_caption, position_for_context
from .captions.pill import heuristic_measurer, make_pil_measurer, resolve_font_path
from .constants import VIDEO
from .context import RenderContext
from .logging_utils import get_logger

log = get_logger("congen.render.captions")


def run(ctx: RenderContext) -> None:
    style_name = ctx.payload.captionStyle
    frame_w = VIDEO["width"]
    caption_dir = ctx.path("captions")
    os.makedirs(caption_dir, exist_ok=True)

    font_path = resolve_font_path()

    # Pick a measurer that works even without Pillow (dry-run).
    if ctx.dry_run or font_path is None:
        measure = heuristic_measurer
        can_render = False
    else:
        try:
            measure = make_pil_measurer(font_path)
            can_render = True
        except Exception:
            measure = heuristic_measurer
            can_render = False

    for spec in ctx.scenes:
        text = spec.scene.caption
        lines, size = fit_caption(text, frame_w, measure)
        spec.caption_lines = lines
        spec.caption_font_pt = size
        # position_for_context feeds the compositor's overlay Y.
        _ = position_for_context(spec.caption_context)

        png_path = ctx.path("captions", f"caption_{spec.scene.id}.png")
        spec.caption_png = png_path

        if can_render and not ctx.dry_run:
            from .captions.pill import render_caption_png

            render_caption_png(
                text, frame_w, png_path,
                style_name=style_name, font_path=font_path,
                emphasis=[e.model_dump() for e in spec.scene.caption_emphasis],
            )

    log.info(
        "captions laid out for %d scenes (style=%s, render=%s)",
        len(ctx.scenes), style_name, can_render and not ctx.dry_run,
    )
