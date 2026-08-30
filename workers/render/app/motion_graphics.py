"""Stage: motion_graphics.

Builds PNG overlays for motion-graphic scenes (statistic_card, title_card, cta,
lower_third, graphic). Overlays are consumed as looped stills
(`-loop 1 -t {dur}`) so the alpha stays visible (the v7 "CTA-invisible" bug came
from single-frame PNG + st>0 fades). Text is auto-sized like captions.
"""

from __future__ import annotations

import os

from .captions.layout import fit_caption
from .captions.pill import heuristic_measurer, make_pil_measurer, resolve_font_path
from .constants import VIDEO
from .context import RenderContext
from .logging_utils import get_logger

log = get_logger("congen.render.motion_graphics")

_GRAPHIC_MOTIONS = {
    "statistic_card", "title_card", "cta", "lower_third", "emphasis_pop",
}


def _needs_graphic(spec) -> bool:
    return (
        spec.scene.visual_type == "graphic"
        or spec.scene.motion in _GRAPHIC_MOTIONS
    )


def run(ctx: RenderContext) -> None:
    frame_w = VIDEO["width"]
    graphics_dir = ctx.path("graphics")
    os.makedirs(graphics_dir, exist_ok=True)
    font_path = resolve_font_path()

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

    count = 0
    for spec in ctx.scenes:
        if not _needs_graphic(spec):
            continue
        count += 1
        # Use the scene's caption / cta as the graphic text; auto-size it.
        text = spec.scene.caption
        _lines, _size = fit_caption(text, frame_w, measure)

        png_path = ctx.path("graphics", f"graphic_{spec.scene.id}.png")
        spec.graphic_png = png_path

        if can_render and not ctx.dry_run:
            from .captions.pill import render_caption_png

            render_caption_png(
                text, frame_w, png_path,
                style_name="bold_emphasis", font_path=font_path,
            )

    log.info("motion graphics prepared for %d scenes", count)
