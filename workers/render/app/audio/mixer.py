"""The v7 audio mixer.

Builds the audio half of the filter_complex:
  - voice (avatar/VO) -> voice chain -> level
  - BGM -> level (well under voice)
  - each SFX -> delay to its cue + level (30-40% of voice)
  - amix=inputs=N:normalize=0   <-- MANDATORY (normalize=1 crushes voice)
  - master: loudnorm=I=-10.5:TP=-2.5:LRA=11,volume=-0.4dB

The output label is [aout].
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional

from ..constants import AUDIO
from .voice_chain import build_voice_filter


@dataclass
class SfxEvent:
    # input stream index (the ffmpeg -i order) for this SFX file
    input_index: int
    # cue time in seconds from the start of the reel
    at_seconds: float
    # linear gain override (defaults to AUDIO levels.sfx)
    gain: Optional[float] = None


def build_audio_filtergraph(
    voice_label: Optional[str],
    bgm_label: Optional[str],
    sfx_events: Optional[List[SfxEvent]] = None,
    *,
    sfx_labels_by_index: Optional[dict] = None,
) -> str:
    """Return the audio filter_complex (semicolon-joined) ending in [aout].

    `voice_label`/`bgm_label` are input stream labels like "0:a". SFX events
    reference their own input indices. All inputs are mixed with
    amix=inputs=N:normalize=0, then the master loudnorm is applied.
    """
    sfx_events = sfx_events or []
    parts: List[str] = []
    mix_inputs: List[str] = []

    levels = AUDIO["levels"]

    # --- Voice: cleanup chain + level ---
    if voice_label is not None:
        parts.append(build_voice_filter(voice_label, "voice_clean"))
        if levels["voice"] != 1.0:
            parts.append(f"[voice_clean]volume={levels['voice']}[voice_lvl]")
            mix_inputs.append("voice_lvl")
        else:
            mix_inputs.append("voice_clean")

    # --- BGM: sits well under the voice ---
    if bgm_label is not None:
        parts.append(f"[{bgm_label}]volume={levels['bgm']}[bgm_lvl]")
        mix_inputs.append("bgm_lvl")

    # --- SFX: delay to cue + level (30-40% of voice) ---
    for i, ev in enumerate(sfx_events):
        src = (sfx_labels_by_index or {}).get(ev.input_index, f"{ev.input_index}:a")
        gain = ev.gain if ev.gain is not None else levels["sfx"]
        delay_ms = int(round(ev.at_seconds * 1000))
        out = f"sfx{i}"
        parts.append(
            f"[{src}]adelay={delay_ms}|{delay_ms},volume={gain}[{out}]"
        )
        mix_inputs.append(out)

    if not mix_inputs:
        # Silence fallback so the graph is always valid.
        parts.append("anullsrc=r=48000:cl=stereo[aout]")
        return ";".join(parts)

    n = len(mix_inputs)
    normalize = AUDIO["amix_normalize"]  # MUST be 0
    mixed_in = "".join(f"[{lbl}]" for lbl in mix_inputs)
    parts.append(
        f"{mixed_in}amix=inputs={n}:normalize={normalize}:duration=longest[mixed]"
    )

    # Master normalization + corrective trim (single pass overshoots).
    parts.append(f"[mixed]{AUDIO['loudnorm_filter']}[aout]")
    return ";".join(parts)
