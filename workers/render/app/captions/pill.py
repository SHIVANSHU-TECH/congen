"""PIL pill caption renderer.

Produces a transparent PNG (frame-width, auto-height) containing the caption,
ready to be overlaid by FFmpeg. PIL is imported lazily so that layout math and
--dry-run work without Pillow installed.

Pill spec (v7): rounded rect, radius = height/2, bg rgba (17,17,17,220), white
Arial/DejaVu Bold ~54pt @1080p, wrap >6 words, auto-shrink if width > 88%.
"""

from __future__ import annotations

import os
from typing import List, Optional, Tuple

from ..constants import CAPTIONS
from .layout import fit_caption
from .styles import CaptionStyle, get_style

# Font search order: bundled Arial-like bold, then DejaVu bold (in the docker
# image via fonts-dejavu-core), then Liberation.
_FONT_CANDIDATES = [
    "Arial Bold.ttf",
    "arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]


def resolve_font_path(explicit: Optional[str] = None) -> Optional[str]:
    if explicit and os.path.isfile(explicit):
        return explicit
    for cand in _FONT_CANDIDATES:
        if os.path.isfile(cand):
            return cand
    return None


def _load_font(font_path: Optional[str], size: int):
    from PIL import ImageFont  # lazy

    if font_path:
        try:
            return ImageFont.truetype(font_path, size)
        except Exception:
            pass
    try:
        return ImageFont.truetype("DejaVuSans-Bold.ttf", size)
    except Exception:
        return ImageFont.load_default()


def make_pil_measurer(font_path: Optional[str]):
    """Return a measure_fn(text, size) -> pixel width backed by PIL."""
    from PIL import ImageDraw, Image  # lazy

    scratch = ImageDraw.Draw(Image.new("RGBA", (8, 8)))
    cache = {}

    def measure(text: str, size: int) -> float:
        font = cache.get(size)
        if font is None:
            font = _load_font(font_path, size)
            cache[size] = font
        box = scratch.textbbox((0, 0), text, font=font)
        return float(box[2] - box[0])

    return measure


def heuristic_measurer(text: str, size: int) -> float:
    """Rough width estimate used only when Pillow is unavailable (dry-run)."""
    return len(text) * size * 0.52


def render_caption_png(
    text: str,
    frame_width: int,
    out_path: str,
    *,
    style_name: str = "pill",
    font_path: Optional[str] = None,
    emphasis: Optional[List[dict]] = None,
) -> Tuple[str, int, int]:
    """Render the caption PNG and return (path, width, height).

    Raises if Pillow is unavailable (callers use this only in real render mode).
    """
    from PIL import Image, ImageDraw  # lazy

    style = get_style(style_name)
    resolved_font = resolve_font_path(font_path)
    measure = make_pil_measurer(resolved_font)

    lines, size = fit_caption(text, frame_width, measure)
    font = _load_font(resolved_font, size)

    scratch = ImageDraw.Draw(Image.new("RGBA", (8, 8)))
    line_heights, line_widths = [], []
    for line in lines:
        box = scratch.textbbox((0, 0), line or " ", font=font)
        line_widths.append(box[2] - box[0])
        line_heights.append(box[3] - box[1])

    pad_x = CAPTIONS["pill"]["padding_x"]
    pad_y = CAPTIONS["pill"]["padding_y"]
    line_gap = int(size * 0.25)
    text_w = max(line_widths) if line_widths else 0
    text_h = sum(line_heights) + line_gap * (len(lines) - 1)

    box_w = min(frame_width, text_w + pad_x * 2)
    box_h = text_h + pad_y * 2

    img = Image.new("RGBA", (frame_width, box_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    x0 = (frame_width - box_w) // 2
    if style.pill_background:
        radius = box_h // 2  # full pill
        draw.rounded_rectangle(
            [x0, 0, x0 + box_w, box_h], radius=radius, fill=tuple(style.pill_bg)
        )

    y = pad_y
    for line, lw, lh in zip(lines, line_widths, line_heights):
        lx = (frame_width - lw) // 2
        if style.shadow and not style.pill_background:
            draw.text((lx + 2, y + 2), line, font=font, fill=(0, 0, 0, 180))
        draw.text((lx, y), line, font=font, fill=tuple(style.text_color))
        y += lh + line_gap

    img.save(out_path)
    return out_path, frame_width, box_h
