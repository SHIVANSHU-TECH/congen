# --- ConGen render worker (Python + FFmpeg) ----------------------------------
# FFmpeg is baked in — the worker constructs FFmpeg commands safely and never
# runs arbitrary user input. Fonts are installed for PIL caption rendering.
FROM python:3.11-slim-bookworm

# System deps: ffmpeg (video), fonts (captions), libs for Pillow/opencv.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg \
      fonts-dejavu-core \
      fonts-liberation \
      libgl1 \
      libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY workers/render/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY workers/render ./

ENV FFMPEG_PATH=/usr/bin/ffmpeg \
    FFPROBE_PATH=/usr/bin/ffprobe \
    PYTHONUNBUFFERED=1

# The worker is a BullMQ consumer (long-running). It connects to REDIS_URL.
CMD ["python", "-m", "app.worker"]
