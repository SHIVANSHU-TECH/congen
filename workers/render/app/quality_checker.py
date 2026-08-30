"""Stage: quality_check.

Probes the encoded reel and builds a QualityReport matching the shared
`QualityReport` shape: dimensions, fps, duration, audio presence, and measured
loudness/true-peak (best-effort via ffmpeg ebur128).
"""

from __future__ import annotations

import json
import re
import subprocess
from typing import Any, Dict, List, Optional

from .constants import LOUDNESS, SCENE_PLAN, VIDEO
from .context import RenderContext
from .ffmpeg import ffprobe_json
from .logging_utils import get_logger

log = get_logger("congen.render.quality")


def _check(name: str, passed: bool, detail: str, severity: str = "info") -> Dict[str, Any]:
    return {"name": name, "passed": passed, "detail": detail,
            "severity": severity if passed else "error"}


def _measure_loudness(ffmpeg_path: str, path: str):
    """Return (integrated_lufs, true_peak_db) via ebur128, or (None, None)."""
    try:
        proc = subprocess.run(
            [ffmpeg_path, "-hide_banner", "-nostats", "-i", path,
             "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            stdin=subprocess.DEVNULL, timeout=300, check=False,
        )
        text = (proc.stderr or b"").decode("utf-8", "replace")
        lufs = _last_float(text, r"I:\s*(-?\d+\.?\d*)\s*LUFS")
        tp = _last_float(text, r"Peak:\s*(-?\d+\.?\d*)\s*dBFS")
        return lufs, tp
    except Exception as exc:  # pragma: no cover - best effort
        log.info("loudness measurement failed: %s", exc)
        return None, None


def _last_float(text: str, pattern: str) -> Optional[float]:
    matches = re.findall(pattern, text)
    return float(matches[-1]) if matches else None


def build_report(ctx: RenderContext, probe: dict,
                 lufs: Optional[float], tp: Optional[float]) -> Dict[str, Any]:
    streams = probe.get("streams", [])
    vstream = next((s for s in streams if s.get("codec_type") == "video"), {})
    astream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    fmt = probe.get("format", {})

    width = int(vstream.get("width", 0)) or None
    height = int(vstream.get("height", 0)) or None
    duration = float(fmt.get("duration", 0.0)) or None

    checks: List[Dict[str, Any]] = []
    checks.append(_check(
        "dimensions",
        width == VIDEO["width"] and height == VIDEO["height"],
        f"{width}x{height} (expected {VIDEO['width']}x{VIDEO['height']})",
    ))
    checks.append(_check("has_audio", astream is not None, "audio stream present"))

    target = ctx.plan.duration
    tol = SCENE_PLAN["duration_tolerance_seconds"] + 1.0
    checks.append(_check(
        "duration",
        duration is not None and abs(duration - target) <= tol,
        f"{duration}s (target {target}s +/-{tol}s)",
    ))

    if lufs is not None:
        # Allow a generous window around the -14.64 LUFS target.
        checks.append(_check(
            "loudness",
            abs(lufs - LOUDNESS["target_lufs"]) <= 2.0,
            f"{lufs} LUFS (target {LOUDNESS['target_lufs']})",
            severity="warn",
        ))

    passed = all(c["passed"] for c in checks if c["severity"] != "warn")
    return {
        "passed": passed,
        "checks": checks,
        "measuredLufs": lufs,
        "measuredTruePeakDb": tp,
        "durationSeconds": duration,
        "width": width,
        "height": height,
    }


def run(ctx: RenderContext) -> None:
    if ctx.dry_run or not ctx.output_path:
        ctx.quality_report = {
            "passed": True, "checks": [], "measuredLufs": None,
            "measuredTruePeakDb": None, "durationSeconds": None,
            "width": None, "height": None,
        }
        return
    probe = ffprobe_json(ctx.settings.ffprobe_path, ctx.output_path)
    lufs, tp = _measure_loudness(ctx.settings.ffmpeg_path, ctx.output_path)
    ctx.quality_report = build_report(ctx, probe, lufs, tp)
    log.info("quality: passed=%s", ctx.quality_report["passed"])
