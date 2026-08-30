"""Stage: encoding (composition half).

Assembles the full FFmpeg command as an ARGUMENT LIST: registers every input,
builds the video filter_complex (per-scene visual -> caption/graphic overlay ->
cross-dissolve chain -> optional light leak) and the audio filter_complex (via
audio.mixer, ending in amix=inputs=N:normalize=0 + master loudnorm), then wires
the maps. Nothing here is shell-interpolated.
"""

from __future__ import annotations

from typing import Optional

from .audio.mixer import SfxEvent, build_audio_filtergraph
from .captions.layout import position_for_context
from .constants import VIDEO
from .context import RenderContext
from .effects import ken_burns as kb
from .effects import light_leaks as ll
from .ffmpeg import FFmpegCommand
from .logging_utils import get_logger

log = get_logger("congen.render.compositor")

W = VIDEO["width"]
H = VIDEO["height"]
FPS = VIDEO["fps"]


def _color_src(dur: float) -> str:
    return f"color=c=black:s={W}x{H}:r={FPS}:d={dur:.3f}"


def build_command(ctx: RenderContext, output_path: str) -> FFmpegCommand:
    cmd = FFmpegCommand(ffmpeg_path=ctx.settings.ffmpeg_path)

    # --- Inputs -------------------------------------------------------------
    avatar_idx: Optional[int] = None
    if ctx.avatar_path:
        avatar_idx = cmd.add_input(ctx.avatar_path)

    for spec in ctx.scenes:
        dur = spec.duration
        # visual source input
        if spec.layout == "host":
            spec._asset_idx = avatar_idx
        elif spec.asset_path:
            pre = ["-loop", "1", "-t", f"{dur:.3f}"] if spec.asset_is_image else []
            spec._asset_idx = cmd.add_input(spec.asset_path, pre)
        else:
            # graphic-only / fallback: synthetic black background
            spec._asset_idx = cmd.add_input(_color_src(dur), ["-f", "lavfi", "-t", f"{dur:.3f}"])
        # caption overlay input (looped still for the scene duration)
        spec._cap_idx = cmd.add_input(spec.caption_png, ["-loop", "1", "-t", f"{dur:.3f}"])
        # motion-graphic overlay input
        spec._gfx_idx = None
        if spec.graphic_png:
            spec._gfx_idx = cmd.add_input(spec.graphic_png, ["-loop", "1", "-t", f"{dur:.3f}"])

    bgm_idx: Optional[int] = None
    if ctx.bgm_path:
        bgm_idx = cmd.add_input(ctx.bgm_path)

    sfx_events = []
    for cue in ctx.sfx_paths:
        idx = cmd.add_input(cue["path"])
        sfx_events.append(SfxEvent(input_index=idx, at_seconds=cue["at"]))

    leak_idx: Optional[int] = None
    if ctx.light_leak_count > 0:
        leak_idx = cmd.add_input(ll.light_leak_source(),
                                 ["-f", "lavfi", "-t", f"{ctx.total_duration:.3f}"])

    # --- Video filter_complex ----------------------------------------------
    _build_video(ctx, cmd, avatar_idx, leak_idx)

    # --- Audio filter_complex ----------------------------------------------
    voice_label = f"{avatar_idx}:a" if avatar_idx is not None else None
    bgm_label = f"{bgm_idx}:a" if bgm_idx is not None else None
    cmd.add_filter(build_audio_filtergraph(voice_label, bgm_label, sfx_events))

    cmd.add_map("[vout]")
    cmd.add_map("[aout]")
    cmd.output_path = output_path
    return cmd


def _build_video(ctx, cmd, avatar_idx, leak_idx) -> None:
    scene_labels = []
    for spec in ctx.scenes:
        i = spec.index
        dur = spec.duration
        s, e = spec.scene.start, spec.scene.end
        aidx = spec._asset_idx

        if spec.layout == "host":
            cmd.add_filter(
                f"[{aidx}:v]trim={s:.3f}:{e:.3f},setpts=PTS-STARTPTS,"
                f"{kb.host_zoompan(dur, spec.motion_direction)}[vraw{i}]"
            )
        elif spec.layout == "split" and avatar_idx is not None:
            half = H // 2
            cmd.add_filter(
                f"[{aidx}:v]trim=0:{dur:.3f},setpts=PTS-STARTPTS,"
                f"scale={W}:{half}:force_original_aspect_ratio=increase,"
                f"crop={W}:{half}[top{i}]"
            )
            cmd.add_filter(
                f"[{avatar_idx}:v]trim={s:.3f}:{e:.3f},setpts=PTS-STARTPTS,"
                f"scale={W}:{half}:force_original_aspect_ratio=increase,"
                f"crop={W}:{half}[bot{i}]"
            )
            cmd.add_filter(f"[top{i}][bot{i}]vstack=inputs=2[vraw{i}]")
        elif spec.asset_is_image:
            cmd.add_filter(
                f"[{aidx}:v]{kb.ken_burns(dur, spec.motion_direction)}[vraw{i}]"
            )
        elif spec.asset_path:
            fit = kb.blur_pad() if spec.asset_orientation == "landscape" else kb.fill_frame()
            cmd.add_filter(
                f"[{aidx}:v]trim=0:{dur:.3f},setpts=PTS-STARTPTS,{fit}[vraw{i}]"
            )
        else:
            cmd.add_filter(f"[{aidx}:v]null[vraw{i}]")

        # Normalize size / sar / fps for xfade + overlay captions/graphics.
        cmd.add_filter(
            f"[vraw{i}]scale={W}:{H},setsar=1,fps={FPS},format=yuva420p[vfit{i}]"
        )
        frac = position_for_context(spec.caption_context)
        cur = f"vfit{i}"
        cmd.add_filter(
            f"[{cur}][{spec._cap_idx}:v]overlay=x=0:y=H*{frac:.3f}-h/2:"
            f"eof_action=pass:format=auto[vcap{i}]"
        )
        cur = f"vcap{i}"
        if spec._gfx_idx is not None:
            cmd.add_filter(
                f"[{cur}][{spec._gfx_idx}:v]overlay=(W-w)/2:(H-h)/2:"
                f"eof_action=pass[vgfx{i}]"
            )
            cur = f"vgfx{i}"
        cmd.add_filter(f"[{cur}]format=yuv420p[scene{i}]")
        scene_labels.append(f"scene{i}")

    # Cross-dissolve chain (0.12s) between consecutive scenes.
    dissolve = ctx.dissolve_seconds
    if len(scene_labels) == 1:
        cmd.add_filter(f"[{scene_labels[0]}]null[vchain]")
    else:
        acc = ctx.scenes[0].duration
        prev = scene_labels[0]
        for i in range(1, len(scene_labels)):
            offset = max(0.0, acc - dissolve)
            out = "vchain" if i == len(scene_labels) - 1 else f"vx{i}"
            cmd.add_filter(
                f"[{prev}][{scene_labels[i]}]xfade=transition=dissolve:"
                f"duration={dissolve:.3f}:offset={offset:.3f}[{out}]"
            )
            acc = acc + ctx.scenes[i].duration - dissolve
            prev = out

    # Optional light leak (first N transitions -> subtle screen-blended flare).
    if leak_idx is not None:
        cmd.add_filter(f"[{leak_idx}:v]scale={W}:{H},format=yuv420p[leakfit]")
        cmd.add_filter(ll.screen_blend("vchain", "leakfit", "vout"))
    else:
        cmd.add_filter("[vchain]format=yuv420p[vout]")
