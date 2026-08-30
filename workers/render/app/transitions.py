"""Stage: applying_transitions.

Computes the cross-dissolve plan between consecutive scenes (0.12s) and marks
which of the first N transitions get a light leak. The actual xfade/blend wiring
happens in the compositor; this stage validates and records the plan.
"""

from __future__ import annotations

from .constants import MOTION
from .context import RenderContext
from .logging_utils import get_logger

log = get_logger("congen.render.transitions")


def run(ctx: RenderContext) -> None:
    ctx.dissolve_seconds = MOTION["dissolve_seconds"]
    transitions = max(0, len(ctx.scenes) - 1)
    ctx.light_leak_count = min(MOTION["light_leak_transitions"], transitions)
    log.info(
        "transitions: %d dissolves (%.2fs), light leaks on first %d",
        transitions, ctx.dissolve_seconds, ctx.light_leak_count,
    )
