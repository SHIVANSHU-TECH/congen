"""Caption layout math — wrapping + auto-shrink.

This module is PURE and dependency-free: text measurement is injected via a
`measure_fn(text, font_size) -> pixel_width` callable. The production renderer
passes a PIL-backed measurer; unit tests pass a deterministic fake. This keeps
the wrapping/auto-shrink logic testable without Pillow or fonts.
"""

from __future__ import annotations

from typing import Callable, List, Tuple

from ..constants import CAPTIONS

MeasureFn = Callable[[str, int], float]


def wrap_caption(text: str, max_words_per_line: int = None) -> List[str]:
    """Wrap a caption into <=2 balanced lines when it exceeds the word budget.

    <= max_words_per_line words stay on a single line. Otherwise we split into
    two roughly-balanced lines (the v7 behaviour).
    """
    if max_words_per_line is None:
        max_words_per_line = CAPTIONS["max_words_per_line"]

    words = text.split()
    if len(words) <= max_words_per_line:
        return [" ".join(words)] if words else [""]

    # Balance across two lines.
    split = (len(words) + 1) // 2
    return [" ".join(words[:split]), " ".join(words[split:])]


def _widest(lines: List[str], size: int, measure_fn: MeasureFn) -> float:
    return max((measure_fn(line, size) for line in lines if line), default=0.0)


def fit_caption(
    text: str,
    frame_width: int,
    measure_fn: MeasureFn,
    *,
    font_size: int = None,
    min_font_size: int = None,
    step: int = None,
    max_width_fraction: float = None,
    max_words_per_line: int = None,
) -> Tuple[List[str], int]:
    """Return (wrapped_lines, chosen_font_size).

    Starts at the configured font size, wraps, then shrinks by `step` until the
    widest line fits within `max_width_fraction` of the frame, clamped at
    `min_font_size`.
    """
    font_size = font_size if font_size is not None else CAPTIONS["font_size_pt"]
    min_font_size = (
        min_font_size if min_font_size is not None else CAPTIONS["min_font_size_pt"]
    )
    step = step if step is not None else CAPTIONS["auto_shrink_step_pt"]
    max_width_fraction = (
        max_width_fraction
        if max_width_fraction is not None
        else CAPTIONS["max_width_fraction"]
    )

    lines = wrap_caption(text, max_words_per_line)
    max_px = frame_width * max_width_fraction

    size = font_size
    while size > min_font_size and _widest(lines, size, measure_fn) > max_px:
        size = max(min_font_size, size - step)

    return lines, size


def position_for_context(context: str) -> float:
    """Face-aware caption center as a fraction of frame height.

    context in {"host", "broll_with_face", "broll_no_face"}.
    """
    return CAPTIONS["position_by_context"].get(
        context, CAPTIONS["position_by_context"]["broll_no_face"]
    )
