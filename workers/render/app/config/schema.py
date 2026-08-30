"""Pydantic models mirroring the shared TS contracts (scene-plan.ts, render.ts).

Incoming BullMQ job JSON is validated here BEFORE anything touches FFmpeg. We
fail loudly on bad input — never pass unvalidated AI output into a subprocess.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    ValidationError,
    field_validator,
    model_validator,
)

from ..constants import SCENE_PLAN

# ---- Enumerated vocab (kept as str Literals via validation) ----------------

VISUAL_TYPES = {
    "host",
    "broll_video",
    "broll_image",
    "split",
    "graphic",
    "generated_image",
}
LAYOUTS = {"host", "broll", "split", "auto"}
MOTIONS = {
    "zoom_in", "zoom_out", "pan", "text_reveal", "fade", "slide", "scale",
    "emphasis_pop", "lower_third", "statistic_card", "title_card", "cta", "none",
}
SFX = {"whoosh", "pop", "crackle", "riser", "impact", "none"}
BGM_MOODS = {
    "tension", "epic", "triumph", "suspense", "uplifting", "calm", "neutral",
}
RENDER_TIERS = {"standard", "premium"}


def _one_of(name: str, allowed: set):
    def _v(value: str) -> str:
        if value not in allowed:
            raise ValueError(f"{name} must be one of {sorted(allowed)}, got {value!r}")
        return value

    return _v


# ---- Caption emphasis ------------------------------------------------------


class CaptionEmphasis(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1)
    color: Optional[str] = None

    @field_validator("color")
    @classmethod
    def _hex(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        import re

        if not re.fullmatch(r"#[0-9a-fA-F]{6}", v):
            raise ValueError("color must be a 6-digit hex color, e.g. #FFD24C")
        return v


# ---- Scene -----------------------------------------------------------------


class Scene(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: int = Field(gt=0)
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    narration: str = Field(min_length=1)
    visual_type: str
    visual_prompt: str = Field(min_length=1)
    asset_query: Optional[str] = None
    caption: str = Field(min_length=1)
    caption_emphasis: List[CaptionEmphasis] = Field(default_factory=list)
    layout: str = "auto"
    motion: str = "none"
    sfx: str = "none"
    bgm_mood: str = "neutral"

    _v_visual = field_validator("visual_type")(_one_of("visual_type", VISUAL_TYPES))
    _v_layout = field_validator("layout")(_one_of("layout", LAYOUTS))
    _v_motion = field_validator("motion")(_one_of("motion", MOTIONS))
    _v_sfx = field_validator("sfx")(_one_of("sfx", SFX))
    _v_bgm = field_validator("bgm_mood")(_one_of("bgm_mood", BGM_MOODS))

    @property
    def duration(self) -> float:
        return self.end - self.start

    @model_validator(mode="after")
    def _check(self) -> "Scene":
        if self.end <= self.start:
            raise ValueError("scene.end must be greater than scene.start")
        dur = self.end - self.start
        lo, hi = SCENE_PLAN["min_scene_seconds"], SCENE_PLAN["max_scene_seconds"]
        if not (lo <= dur <= hi):
            raise ValueError(f"scene duration must be between {lo}s and {hi}s (got {dur})")
        low = self.caption.lower()
        for e in self.caption_emphasis:
            if e.text.lower() not in low:
                raise ValueError(
                    f"caption_emphasis {e.text!r} must occur within the caption"
                )
        return self


class Cta(BaseModel):
    model_config = ConfigDict(extra="ignore")
    text: str = Field(min_length=1)


class ScenePlan(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str = Field(min_length=1)
    hook: str = Field(min_length=1)
    duration: float = Field(gt=0)
    scenes: List[Scene]
    cta: Cta

    @model_validator(mode="after")
    def _check(self) -> "ScenePlan":
        n = len(self.scenes)
        if n < SCENE_PLAN["min_scenes"] or n > SCENE_PLAN["max_scenes"]:
            raise ValueError(
                f"scene count must be between {SCENE_PLAN['min_scenes']} and "
                f"{SCENE_PLAN['max_scenes']} (got {n})"
            )
        if self.scenes[0].start != 0:
            raise ValueError("first scene must start at 0")

        seen = set()
        for i, s in enumerate(self.scenes):
            if s.id in seen:
                raise ValueError(f"duplicate scene id {s.id}")
            seen.add(s.id)
            if i > 0:
                prev = self.scenes[i - 1]
                if abs(s.start - prev.end) > 0.001:
                    raise ValueError(
                        f"scene {i} must start where scene {i - 1} ends "
                        "(gap/overlap not allowed)"
                    )

        last = self.scenes[-1]
        tol = SCENE_PLAN["duration_tolerance_seconds"]
        if abs(last.end - self.duration) > tol:
            raise ValueError(
                f"scenes end at {last.end}s but plan.duration is {self.duration}s "
                f"(tolerance +/-{tol}s)"
            )
        return self


# ---- Worker job payload (api -> render worker) -----------------------------


class RenderJobPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    jobId: str = Field(min_length=1)
    projectId: str = Field(min_length=1)
    tier: str = "standard"
    captionStyle: str = "pill"
    scenePlan: ScenePlan
    avatarKey: Optional[str] = None
    assetKeysByScene: Dict[str, List[str]] = Field(default_factory=dict)

    _v_tier = field_validator("tier")(_one_of("tier", RENDER_TIERS))


class PayloadError(Exception):
    """Raised when an incoming job payload fails validation."""


def parse_payload(raw: Any) -> RenderJobPayload:
    """Validate raw job JSON into a RenderJobPayload or raise PayloadError."""
    try:
        return RenderJobPayload.model_validate(raw)
    except ValidationError as exc:  # pragma: no cover - message formatting
        raise PayloadError(str(exc)) from exc
