"""SAFE FFmpeg command builder.

Commands are built as ARGUMENT LISTS and executed with subprocess (never
shell=True with interpolated user strings). Filenames are sanitized and inputs
validated before execution.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
from dataclasses import dataclass, field
from typing import List, Optional, Sequence

from .logging_utils import get_logger

log = get_logger("congen.render.ffmpeg")

# Characters we allow in a generated on-disk filename (we generate these, never
# trust names from the payload directly).
_SAFE_NAME = re.compile(r"[^A-Za-z0-9._-]")


def sanitize_filename(name: str) -> str:
    """Reduce an arbitrary string to a safe, flat filename component."""
    name = os.path.basename(name.replace("\\", "/"))
    name = _SAFE_NAME.sub("_", name)
    name = name.strip("._") or "file"
    return name[:180]


def validate_input_path(path: str, allowed_root: Optional[str] = None) -> str:
    """Ensure an input file exists and (optionally) lives under allowed_root."""
    real = os.path.realpath(path)
    if allowed_root is not None:
        root = os.path.realpath(allowed_root)
        if os.path.commonpath([real, root]) != root:
            raise ValueError(f"input path escapes allowed root: {path!r}")
    if not os.path.isfile(real):
        raise FileNotFoundError(f"ffmpeg input not found: {path!r}")
    return real


@dataclass
class FFInput:
    path: str
    # Pre-input options (e.g. loop an image, trim, set fps for a still).
    pre_args: List[str] = field(default_factory=list)


@dataclass
class FFmpegCommand:
    """Accumulates inputs, a filter_complex, maps and output options, then
    materializes a fully-quoted-free argument list for subprocess."""

    ffmpeg_path: str = "ffmpeg"
    inputs: List[FFInput] = field(default_factory=list)
    filter_parts: List[str] = field(default_factory=list)
    maps: List[str] = field(default_factory=list)
    output_args: List[str] = field(default_factory=list)
    output_path: str = ""
    overwrite: bool = True

    def add_input(self, path: str, pre_args: Optional[Sequence[str]] = None) -> int:
        """Add an input; returns its index (for stream labels [i:v]/[i:a])."""
        self.inputs.append(FFInput(path=path, pre_args=list(pre_args or [])))
        return len(self.inputs) - 1

    def add_filter(self, part: str) -> None:
        if part:
            self.filter_parts.append(part)

    def set_filter_complex(self, graph: str) -> None:
        self.filter_parts = [graph] if graph else []

    def add_map(self, label: str) -> None:
        self.maps.append(label)

    def set_output(self, path: str, args: Sequence[str]) -> None:
        self.output_path = path
        self.output_args = list(args)

    def build(self) -> List[str]:
        """Return the full argument list (arg[0] == ffmpeg binary)."""
        args: List[str] = [self.ffmpeg_path, "-hide_banner"]
        if self.overwrite:
            args.append("-y")
        for inp in self.inputs:
            args.extend(inp.pre_args)
            args.extend(["-i", inp.path])
        if self.filter_parts:
            args.extend(["-filter_complex", ";".join(self.filter_parts)])
        for m in self.maps:
            args.extend(["-map", m])
        args.extend(self.output_args)
        if self.output_path:
            args.append(self.output_path)
        return args

    def render_string(self) -> str:
        """Human-readable, shell-escaped preview (for --dry-run only)."""
        import shlex

        return " ".join(shlex.quote(a) for a in self.build())

    def run(self, timeout: Optional[int] = None) -> subprocess.CompletedProcess:
        args = self.build()
        log.info("ffmpeg exec: %d inputs, output=%s", len(self.inputs), self.output_path)
        proc = subprocess.run(
            args,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=timeout,
            check=False,
        )
        if proc.returncode != 0:
            tail = (proc.stderr or b"").decode("utf-8", "replace")[-2000:]
            raise RuntimeError(f"ffmpeg failed (code {proc.returncode}):\n{tail}")
        return proc


def ffprobe_json(ffprobe_path: str, path: str, timeout: int = 60) -> dict:
    """Probe a media file, returning the parsed ffprobe JSON."""
    args = [
        ffprobe_path, "-v", "error", "-print_format", "json",
        "-show_format", "-show_streams", path,
    ]
    proc = subprocess.run(
        args, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        stdin=subprocess.DEVNULL, timeout=timeout, check=False,
    )
    if proc.returncode != 0:
        tail = (proc.stderr or b"").decode("utf-8", "replace")[-1000:]
        raise RuntimeError(f"ffprobe failed for {os.path.basename(path)}: {tail}")
    return json.loads(proc.stdout.decode("utf-8", "replace") or "{}")
