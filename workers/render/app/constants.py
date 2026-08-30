"""Frozen render + pipeline constants.

These are the *proven* v7 production values, mirrored VERBATIM from
`packages/shared/src/constants.ts`. They are the contract between the TS layer
and this Python worker. Changing a value here changes every render output.
"""

from __future__ import annotations

# ---- Canvas / encoding -----------------------------------------------------

VIDEO = {
    "width": 1080,
    "height": 1920,
    "aspect_ratio": "9:16",
    "fps": 25,
    "video_codec": "libx264",
    "preset": "slow",
    "crf": 18,
    "maxrate_kbps": 8000,
    "bufsize_kbps": 12000,
    "pixel_format": "yuv420p",
    "faststart": True,
    "audio_codec": "aac",
    "audio_bitrate_kbps": 192,
    "audio_sample_rate": 48000,
}

# ---- Loudness targets (EBU R128) ------------------------------------------

LOUDNESS = {
    "target_lufs": -14.64,
    "true_peak_db": -1.46,
    "loudnorm_i": -10.5,
    "loudnorm_tp": -2.5,
    "loudnorm_lra": 11,
    "post_trim_db": -0.4,
}

# ---- Audio engine ----------------------------------------------------------

AUDIO = {
    # Voice cleanup + presence chain, applied BEFORE mixing. Order matters.
    "voice_chain": [
        "afftdn=nr=12:nf=-25:tn=1",       # denoise
        "highpass=f=80",                   # kill rumble
        "equalizer=f=200:t=q:w=2:g=-2",    # tame mud
        "equalizer=f=3000:t=q:w=1.5:g=3",  # presence
        "volume=2.5",                      # bring up to mix level
    ],
    # MANDATORY: normalize=0. With the default normalize=1, amix divides every
    # input by N and the voice collapses to ~-40 LUFS.
    "amix_normalize": 0,
    # Final master normalization (single pass) + the corrective trim.
    "loudnorm_filter": "loudnorm=I=-10.5:TP=-2.5:LRA=11,volume=-0.4dB",
    # Relative mix levels (linear gain multipliers, pre-loudnorm).
    "levels": {
        "voice": 1.0,
        "bgm": 0.18,   # BGM MUST sit under the voice
        "sfx": 0.35,   # 30-40% of voice
    },
    # BGM ducks under narration by this much while voice is present.
    "bgm_duck_db": -9,
}

# ---- Motion / transitions --------------------------------------------------

MOTION = {
    "ken_burns_zoom_per_frame": 0.0008,
    "host_zoom_amount": 0.04,
    "host_upscale": 1.1,
    "dissolve_seconds": 0.12,
    "light_leak_transitions": 3,   # light leaks on the FIRST N cuts only
    "split_feather_px": 80,
}

# ---- Captions --------------------------------------------------------------

CAPTIONS = {
    "font_family": "Arial Bold",
    "font_size_pt": 54,
    "min_font_size_pt": 30,
    "auto_shrink_step_pt": 4,
    "max_width_fraction": 0.88,   # shrink if text exceeds 88% of frame width
    "max_words_per_line": 6,      # wrap beyond this
    "pill": {
        "bg": (17, 17, 17, 220),  # rgba
        "padding_x": 40,
        "padding_y": 24,
    },
    # Face-aware vertical position (fraction of frame height, caption center).
    "position_by_context": {
        "host": 0.82,             # avatar face upper/center -> caption low
        "broll_with_face": 0.15,  # face present -> caption high
        "broll_no_face": 0.45,    # no face -> caption mid
    },
}

# ---- Scene-plan constraints ------------------------------------------------

SCENE_PLAN = {
    "min_scenes": 3,
    "max_scenes": 30,
    "min_scene_seconds": 1.0,
    "max_scene_seconds": 20.0,
    "duration_tolerance_seconds": 2.0,
}

# ---- Queue names -----------------------------------------------------------

QUEUE = {"render": "render"}

# ---- R2 object key prefixes ------------------------------------------------


def r2_avatar(project_id: str) -> str:
    return f"projects/{project_id}/avatar"


def r2_assets(project_id: str) -> str:
    return f"projects/{project_id}/assets"


def r2_renders(project_id: str) -> str:
    return f"projects/{project_id}/renders"


def r2_thumbnails(project_id: str) -> str:
    return f"projects/{project_id}/thumbnails"


def r2_temp(project_id: str) -> str:
    return f"projects/{project_id}/temp"


# ---- Ordered render stages (mirror RENDER_STAGE_ORDER) ---------------------

RENDER_STAGE_ORDER = [
    "preparing",
    "parsing_script",
    "processing_avatar",
    "processing_assets",
    "building_scenes",
    "rendering_captions",
    "motion_graphics",
    "mixing_audio",
    "applying_transitions",
    "encoding",
    "quality_check",
    "uploading",
    "done",
]
