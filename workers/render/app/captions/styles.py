"""Caption visual styles: pill / bold_emphasis / minimal / kinetic.

A CaptionStyle describes HOW the pill renderer paints a caption. The four names
mirror the shared `CaptionStyle` enum. Unknown names fall back to 'pill'.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Tuple

from ..constants import CAPTIONS


@dataclass(frozen=True)
class CaptionStyle:
    name: str
    # Draw the rounded pill background behind the text.
    pill_background: bool = True
    pill_bg: Tuple[int, int, int, int] = field(
        default_factory=lambda: tuple(CAPTIONS["pill"]["bg"])
    )
    text_color: Tuple[int, int, int, int] = (255, 255, 255, 255)
    # Scale factor applied to emphasized keywords (bold_emphasis makes them big).
    emphasis_scale: float = 1.0
    # Default emphasis color when the scene doesn't override it.
    emphasis_color: Tuple[int, int, int, int] = (255, 210, 76, 255)  # #FFD24C
    # kinetic reveals words one-by-one (pop-in) instead of all at once.
    kinetic: bool = False
    # thin/minimal: text with a subtle shadow, no pill.
    shadow: bool = False


_STYLES = {
    "pill": CaptionStyle(name="pill"),
    "bold_emphasis": CaptionStyle(name="bold_emphasis", emphasis_scale=1.35),
    "minimal": CaptionStyle(
        name="minimal", pill_background=False, shadow=True, emphasis_scale=1.0
    ),
    "kinetic": CaptionStyle(name="kinetic", kinetic=True, emphasis_scale=1.2),
}


def get_style(name: str) -> CaptionStyle:
    return _STYLES.get(name, _STYLES["pill"])
