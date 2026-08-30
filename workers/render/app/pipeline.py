"""Pipeline orchestrator.

Runs the ordered RENDER_STAGE_ORDER stages, updating the render_jobs row at each
real stage transition (never a fabricated percentage). Returns a result dict.
The same code path serves live renders and --dry-run (which swaps in NullDb /
NullStorage and stops after building the FFmpeg command).
"""

from __future__ import annotations

import os
import tempfile
from typing import Any, Dict, Optional

from . import (
    asset_processor,
    audio_processor,
    avatar_processor,
    caption_renderer,
    compositor,
    exporter,
    motion_graphics,
    quality_checker,
    scene_builder,
    script_parser,
    transitions,
)
from .config.schema import RenderJobPayload, parse_payload
from .constants import RENDER_STAGE_ORDER, r2_renders, r2_thumbnails
from .context import RenderContext
from .logging_utils import get_logger
from .settings import Settings

log = get_logger("congen.render.pipeline")


def run_pipeline(
    raw_payload: Any,
    settings: Settings,
    db,
    storage,
    *,
    dry_run: bool = False,
    work_dir: Optional[str] = None,
) -> Dict[str, Any]:
    payload: RenderJobPayload = (
        raw_payload if isinstance(raw_payload, RenderJobPayload) else parse_payload(raw_payload)
    )

    created_tmp = False
    if work_dir is None:
        work_dir = tempfile.mkdtemp(prefix=f"congen_{payload.jobId}_")
        created_tmp = True
    os.makedirs(work_dir, exist_ok=True)

    ctx = RenderContext(payload=payload, settings=settings, work_dir=work_dir,
                        dry_run=dry_run)
    job_id = payload.jobId

    try:
        for stage in RENDER_STAGE_ORDER:
            db.set_stage(job_id, stage, 0.0)
            _run_stage(stage, ctx, storage, db)

        if dry_run:
            return {
                "dry_run": True,
                "ffmpeg_args": ctx.ffmpeg_args,
                "output_path": ctx.output_path,
                "scenes": len(ctx.scenes),
            }

        return {
            "dry_run": False,
            "output_key": ctx.output_key,
            "thumbnail_key": ctx.thumbnail_key,
            "quality_report": ctx.quality_report,
            "output_path": ctx.output_path,
        }
    except Exception as exc:
        log.info("pipeline failed at job %s: %s", job_id, exc)
        db.set_failed(job_id, str(exc))
        raise
    finally:
        if created_tmp and not dry_run:
            _cleanup(work_dir)


def _run_stage(stage: str, ctx: RenderContext, storage, db) -> None:
    if stage == "preparing":
        return
    if stage == "parsing_script":
        script_parser.run(ctx)
    elif stage == "processing_avatar":
        avatar_processor.run(ctx, storage)
    elif stage == "processing_assets":
        asset_processor.run(ctx, storage)
    elif stage == "building_scenes":
        scene_builder.run(ctx)
    elif stage == "rendering_captions":
        caption_renderer.run(ctx)
    elif stage == "motion_graphics":
        motion_graphics.run(ctx)
    elif stage == "mixing_audio":
        audio_processor.run(ctx)
    elif stage == "applying_transitions":
        transitions.run(ctx)
    elif stage == "encoding":
        exporter.run(ctx)
    elif stage == "quality_check":
        quality_checker.run(ctx)
    elif stage == "uploading":
        _upload(ctx, storage, db)
    elif stage == "done":
        if not ctx.dry_run:
            db.set_done(ctx.payload.jobId, ctx.output_key, ctx.thumbnail_key,
                        ctx.quality_report)


def _upload(ctx: RenderContext, storage, db) -> None:
    if ctx.dry_run or not ctx.output_path:
        return
    project = ctx.payload.projectId
    out_key = f"{r2_renders(project)}/{os.path.basename(ctx.output_path)}"
    storage.upload(ctx.output_path, out_key, "video/mp4")
    ctx.output_key = out_key
    if ctx.thumbnail_path:
        thumb_key = f"{r2_thumbnails(project)}/{os.path.basename(ctx.thumbnail_path)}"
        storage.upload(ctx.thumbnail_path, thumb_key, "image/jpeg")
        ctx.thumbnail_key = thumb_key


def _cleanup(work_dir: str) -> None:
    import shutil

    try:
        shutil.rmtree(work_dir, ignore_errors=True)
    except Exception:  # pragma: no cover
        pass
