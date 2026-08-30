"""Stage: mixing_audio.

Resolves the audio SOURCES for the mix (it does not build the graph itself —
the compositor wires inputs + calls audio.mixer):
  - voice: the avatar clip's audio track (narration/VO for the whole reel)
  - bgm: an optional background bed (well under the voice)
  - sfx: one cue per scene whose `sfx` != 'none', at the scene's start

SFX must be 30-40% of the voice (see AUDIO.levels.sfx). BGM never drops to 0.
"""

from __future__ import annotations

import os

from .context import RenderContext
from .logging_utils import get_logger

log = get_logger("congen.render.audio")


def run(ctx: RenderContext) -> None:
    # --- Voice = avatar audio ---
    if ctx.avatar_path:
        log.info("voice source: avatar audio track")
    else:
        log.info("no avatar audio; mix will be BGM/SFX only")

    # --- BGM bed (optional; resolved by the API or a bundled library) ---
    bgm_candidate = ctx.path("audio", "bgm.mp3")
    if ctx.dry_run or os.path.isfile(bgm_candidate):
        ctx.bgm_path = bgm_candidate
        log.info("bgm bed: %s", os.path.basename(bgm_candidate))

    # --- SFX cues: one per scene with a semantic sfx event ---
    cues = []
    for spec in ctx.scenes:
        name = spec.scene.sfx
        if name and name != "none":
            path = ctx.path("sfx", f"{name}.wav")
            if ctx.dry_run or os.path.isfile(path):
                cues.append({"path": path, "at": spec.scene.start, "name": name})
    ctx.sfx_paths = cues
    log.info("sfx cues: %d", len(cues))
