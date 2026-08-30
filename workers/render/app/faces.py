"""Swappable face-detection abstraction.

Face detection is a KNOWN RISK: OpenCV 5.x removed CascadeClassifier and
FaceDetectorYN, and mediapipe is not always installable. Everything here is
built so a MISSING or BROKEN detector never crashes a render — we degrade to a
safe null detector and rely on the layout's context-based position map.
"""

from __future__ import annotations

from typing import Optional, Tuple

from .logging_utils import get_logger

log = get_logger("congen.render.faces")

# (x, y, w, h) in pixel coords of the detected primary face, or None.
FaceBox = Optional[Tuple[int, int, int, int]]


class FaceDetector:
    """Base interface. Implementations MUST NOT raise from detect()."""

    name = "base"

    def available(self) -> bool:  # pragma: no cover - trivial
        return False

    def detect(self, image_path: str) -> FaceBox:
        raise NotImplementedError


class NullFaceDetector(FaceDetector):
    """Always reports 'no face'. The safe fallback."""

    name = "null"

    def available(self) -> bool:
        return True

    def detect(self, image_path: str) -> FaceBox:
        return None


class OpenCVFaceDetector(FaceDetector):
    """Haar cascade via OpenCV, guarded against the 5.x API removals."""

    name = "opencv"

    def __init__(self) -> None:
        self._cascade = None
        try:
            import cv2  # type: ignore

            data = getattr(cv2, "data", None)
            classifier = getattr(cv2, "CascadeClassifier", None)
            if data is not None and classifier is not None:
                path = data.haarcascades + "haarcascade_frontalface_default.xml"
                cascade = classifier(path)
                if not cascade.empty():
                    self._cascade = cascade
                    self._cv2 = cv2
        except Exception as exc:  # pragma: no cover - environment dependent
            log.info("OpenCV face detector unavailable: %s", exc)
            self._cascade = None

    def available(self) -> bool:
        return self._cascade is not None

    def detect(self, image_path: str) -> FaceBox:
        if self._cascade is None:
            return None
        try:
            img = self._cv2.imread(image_path)
            if img is None:
                return None
            gray = self._cv2.cvtColor(img, self._cv2.COLOR_BGR2GRAY)
            faces = self._cascade.detectMultiScale(gray, 1.1, 5, minSize=(60, 60))
            if len(faces) == 0:
                return None
            x, y, w, h = max(faces, key=lambda f: int(f[2]) * int(f[3]))
            return (int(x), int(y), int(w), int(h))
        except Exception as exc:  # pragma: no cover - defensive
            log.info("OpenCV detect failed, treating as no-face: %s", exc)
            return None


class MediaPipeFaceDetector(FaceDetector):
    """Optional mediapipe backend (preferred when installed)."""

    name = "mediapipe"

    def __init__(self) -> None:
        self._mp = None
        try:
            import mediapipe as mp  # type: ignore

            self._mp = mp
        except Exception as exc:  # pragma: no cover - environment dependent
            log.info("mediapipe unavailable: %s", exc)
            self._mp = None

    def available(self) -> bool:
        return self._mp is not None

    def detect(self, image_path: str) -> FaceBox:
        if self._mp is None:
            return None
        try:
            import cv2  # type: ignore

            img = cv2.imread(image_path)
            if img is None:
                return None
            h, w = img.shape[:2]
            rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            fd = self._mp.solutions.face_detection.FaceDetection(
                model_selection=1, min_detection_confidence=0.5
            )
            with fd as det:
                res = det.process(rgb)
                if not res.detections:
                    return None
                box = res.detections[0].location_data.relative_bounding_box
                return (
                    int(box.xmin * w), int(box.ymin * h),
                    int(box.width * w), int(box.height * h),
                )
        except Exception as exc:  # pragma: no cover - defensive
            log.info("mediapipe detect failed, treating as no-face: %s", exc)
            return None


_DETECTOR: Optional[FaceDetector] = None


def get_face_detector() -> FaceDetector:
    """Return the best available detector; falls back to NullFaceDetector.

    Preference: mediapipe -> opencv -> null. Cached after first resolution.
    """
    global _DETECTOR
    if _DETECTOR is not None:
        return _DETECTOR
    for factory in (MediaPipeFaceDetector, OpenCVFaceDetector):
        try:
            det = factory()
            if det.available():
                log.info("face detector: %s", det.name)
                _DETECTOR = det
                return det
        except Exception:  # pragma: no cover - defensive
            continue
    log.info("face detector: null (no backend available; using context map)")
    _DETECTOR = NullFaceDetector()
    return _DETECTOR


def has_face(image_path: str, detector: Optional[FaceDetector] = None) -> bool:
    """Safe boolean 'is there a face here?' — never raises."""
    det = detector or get_face_detector()
    try:
        return det.detect(image_path) is not None
    except Exception:  # pragma: no cover - defensive
        return False
