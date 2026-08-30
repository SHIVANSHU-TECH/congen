"""ConGen production render worker (Python + FFmpeg + PIL).

A BullMQ consumer that turns a validated ScenePlan into a 1080x1920 9:16
Instagram-ready reel. This ports the proven v7 pipeline; the exact specs live
in `app.constants` (mirrored from packages/shared/src/constants.ts).
"""

__version__ = "1.0.0"
