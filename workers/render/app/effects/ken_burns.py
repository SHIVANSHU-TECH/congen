"""Ken Burns / zoompan filter builders (pure string builders).

All values come from `constants.MOTION`. Landscape sources are blur-padded
(NOT center-cropped) per the v7 spec.
"""

from __future__ import annotations

from ..constants import MOTION, VIDEO

W = VIDEO["width"]
H = VIDEO["height"]
FPS = VIDEO["fps"]


def _frames(duration: float) -> int:
    return max(1, int(round(duration * FPS)))


def ken_burns(duration: float, direction: str = "in", zoom_per_frame: float = None) -> str:
    """Ken Burns zoompan for a still image.

    ~0.0008 zoom increment per frame (~12% over a scene), alternating in/out by
    segment index. Renders at the full 9:16 canvas size.
    """
    zpf = zoom_per_frame if zoom_per_frame is not None else MOTION["ken_burns_zoom_per_frame"]
    n = _frames(duration)
    total = zpf * n
    if direction == "out":
        # start zoomed-in, ease back out to 1.0
        zexpr = f"if(eq(on,0),{1.0 + total:.5f},max(zoom-{zpf:.5f},1.0))"
    else:
        zexpr = f"min(zoom+{zpf:.5f},{1.0 + total:.5f})"
    return (
        f"scale={W * 4}:-1,"
        f"zoompan=z='{zexpr}':d={n}"
        f":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
        f":s={W}x{H}:fps={FPS}"
    )


def host_zoompan(duration: float, direction: str = "in") -> str:
    """Talking-head host push: upscale 1.1x then slow 4% push, alternating."""
    upscale = MOTION["host_upscale"]
    amount = MOTION["host_zoom_amount"]
    n = _frames(duration)
    zpf = amount / n
    if direction == "out":
        zexpr = f"if(eq(on,0),{1.0 + amount:.5f},max(zoom-{zpf:.6f},1.0))"
    else:
        zexpr = f"min(zoom+{zpf:.6f},{1.0 + amount:.5f})"
    return (
        f"scale={int(W * upscale)}:{int(H * upscale)}:force_original_aspect_ratio=increase,"
        f"crop={W}:{H},"
        f"zoompan=z='{zexpr}':d={n}"
        f":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
        f":s={W}x{H}:fps={FPS}"
    )


def blur_pad() -> str:
    """Fit any orientation into 9:16 by blur-padding the background.

    Landscape clips are NOT center-cropped: the scaled clip sits over its own
    blurred, slightly-darkened, upscaled copy.
    """
    return (
        f"split=2[bg][fg];"
        f"[bg]scale={W}:{H}:force_original_aspect_ratio=increase,"
        f"crop={W}:{H},avgblur=25,eq=brightness=-0.15[bgb];"
        f"[fg]scale={W}:{H}:force_original_aspect_ratio=decrease[fgs];"
        f"[bgb][fgs]overlay=(W-w)/2:(H-h)/2"
    )


def fill_frame() -> str:
    """Portrait/vertical b-roll that already fills 9:16."""
    return (
        f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}"
    )


def dark_lift() -> str:
    """Gentle brightness/saturation lift for dark clips."""
    return "eq=brightness=0.06:saturation=1.1"


def split_screen_feather() -> int:
    """Gradient feather height (px) at the vstack seam."""
    return MOTION["split_feather_px"]
