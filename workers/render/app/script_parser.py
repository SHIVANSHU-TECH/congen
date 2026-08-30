"""Stage: parsing_script.

The plan is already schema-validated (config.schema) before it reaches the
worker. Here we materialize the ordered SceneSpec list and derive timeline-level
facts: light-leak budget for the first N transitions.
"""

from __future__ import annotations

from .constants import MOTION
from .context import RenderContext, SceneSpec


def run(ctx: RenderContext) -> None:
    plan = ctx.plan
    ctx.scenes = [SceneSpec(scene=s, index=i) for i, s in enumerate(plan.scenes)]

    # Light leaks only on the first N transitions (there are len-1 transitions).
    transitions = max(0, len(ctx.scenes) - 1)
    ctx.light_leak_count = min(MOTION["light_leak_transitions"], transitions)
    ctx.dissolve_seconds = MOTION["dissolve_seconds"]
