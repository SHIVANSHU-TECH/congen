"""Shared render context passed through the pipeline stages."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from .config.schema import RenderJobPayload, Scene, ScenePlan
from .settings import Settings


@dataclass
class SceneSpec:
    """Per-scene resolved render intent, filled progressively by the stages."""

    scene: Scene
    index: int  # 0-based order

    # Resolved layout/visual decisions (building_scenes).
    layout: str = "auto"
    visual_type: str = "broll_video"
    motion_direction: str = "in"  # alternates in/out by index

    # Local media (processing_avatar / processing_assets).
    asset_path: Optional[str] = None
    asset_is_image: bool = False
    asset_orientation: str = "landscape"

    # Caption (rendering_captions).
    caption_png: Optional[str] = None
    caption_lines: List[str] = field(default_factory=list)
    caption_font_pt: int = 0
    caption_context: str = "broll_no_face"  # host / broll_with_face / broll_no_face
    has_face: bool = False

    # Motion graphic overlay (motion_graphics).
    graphic_png: Optional[str] = None

    @property
    def duration(self) -> float:
        return self.scene.duration


@dataclass
class RenderContext:
    payload: RenderJobPayload
    settings: Settings
    work_dir: str
    dry_run: bool = False

    scenes: List[SceneSpec] = field(default_factory=list)

    # Avatar / voice.
    avatar_path: Optional[str] = None
    voice_input_index: Optional[int] = None

    # Audio sources (mixing_audio).
    bgm_path: Optional[str] = None
    sfx_paths: List[str] = field(default_factory=list)  # (path, at_seconds) tracked separately

    # Transition plan (applying_transitions).
    dissolve_seconds: float = 0.12
    light_leak_count: int = 0

    # Final artifacts.
    ffmpeg_args: List[str] = field(default_factory=list)
    output_path: Optional[str] = None
    thumbnail_path: Optional[str] = None
    output_key: Optional[str] = None
    thumbnail_key: Optional[str] = None
    quality_report: Optional[Dict[str, Any]] = None

    @property
    def plan(self) -> ScenePlan:
        return self.payload.scenePlan

    @property
    def total_duration(self) -> float:
        if not self.scenes:
            return self.plan.duration
        return self.scenes[-1].scene.end

    def path(self, *parts: str) -> str:
        return os.path.join(self.work_dir, *parts)
