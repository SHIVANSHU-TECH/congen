"""Light-leak transition accents.

Light leaks are applied ONLY on the first N transitions (constants.MOTION
["light_leak_transitions"], = 3). We synthesize a warm gradient with the
lavfi `gradients` source and screen-blend it over the transition region, so no
external asset is required.
"""

from __future__ import annotations

from ..constants import MOTION, VIDEO

W = VIDEO["width"]
H = VIDEO["height"]
FPS = VIDEO["fps"]


def max_light_leaks() -> int:
    return MOTION["light_leak_transitions"]


def light_leak_input_args(duration: float = 0.5) -> list:
    """Pre-input args for a synthetic gradient light-leak source (lavfi)."""
    return [
        "-f", "lavfi",
        "-t", f"{duration:.3f}",
        "-i",
    ]


def light_leak_source() -> str:
    """lavfi source string for a warm moving gradient."""
    return (
        f"gradients=s={W}x{H}:c0=0xffb347:c1=0x00000000"
        f":x0=0:y0=0:x1={W}:y1={H}:d=1:speed=0.02:rate={FPS}"
    )


def screen_blend(base_label: str, leak_label: str, out_label: str) -> str:
    """Screen-blend a light-leak stream over a base stream."""
    return (
        f"[{base_label}][{leak_label}]"
        f"blend=all_mode=screen:all_opacity=0.5[{out_label}]"
    )
