"""Voice cleanup + presence chain.

The exact v7 chain, order-sensitive (see constants.AUDIO['voice_chain']):
  afftdn=nr=12:nf=-25:tn=1  (denoise)
  -> highpass=f=80          (kill rumble)
  -> equalizer=f=200:t=q:w=2:g=-2    (tame mud)
  -> equalizer=f=3000:t=q:w=1.5:g=3  (presence)
  -> volume=2.5             (bring up to mix level)
"""

from __future__ import annotations

from typing import List

from ..constants import AUDIO


def voice_chain_filters() -> List[str]:
    """The ordered list of voice filters (copy — never mutate the constant)."""
    return list(AUDIO["voice_chain"])


def build_voice_filter(in_label: str, out_label: str) -> str:
    """Return a filtergraph node: [in]<chain>[out].

    Example: "[0:a]afftdn=...,highpass=f=80,...,volume=2.5[voice]"
    """
    chain = ",".join(voice_chain_filters())
    return f"[{in_label}]{chain}[{out_label}]"
