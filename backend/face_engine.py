import json
import logging
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps
import io

logger = logging.getLogger(__name__)

MODELS_DIR = Path(__file__).resolve().parent / "models"
YUNET_PATH = MODELS_DIR / "face_detection_yunet_2023mar.onnx"
SFACE_PATH = MODELS_DIR / "face_recognition_sface_2021dec.onnx"

YUNET_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/"
    "face_detection_yunet/face_detection_yunet_2023mar.onnx"
)
SFACE_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/"
    "face_recognition_sface/face_recognition_sface_2021dec.onnx"
)

# OpenCV SFace cosine similarity calibration for 1:N search across 2,600+ faces:
# Random different-person max similarity across 2,641 faces is ~0.588;
# same-person matches typically score >= 0.60..0.98.
DEFAULT_COSINE_THRESHOLD = 0.60
DEFAULT_MIN_CONFIDENCE = 80.0


def ensure_models_downloaded() -> None:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    for path, url in [(YUNET_PATH, YUNET_URL), (SFACE_PATH, SFACE_URL)]:
        if not path.exists() or path.stat().st_size < 10000:
            logger.info("Downloading face model %s ...", path.name)
            urllib.request.urlretrieve(url, str(path))
            logger.info("Saved %s (%d bytes)", path.name, path.stat().st_size)


class FaceEngine:
    def __init__(self) -> None:
        self._detector = None
        self._recognizer = None

    def _load(self) -> None:
        if self._detector is not None and self._recognizer is not None:
            return
        ensure_models_downloaded()
        self._detector = cv2.FaceDetectorYN.create(
            str(YUNET_PATH),
            "",
            (320, 320),
            score_threshold=0.75,
            nms_threshold=0.3,
            top_k=5000,
        )
        self._recognizer = cv2.FaceRecognizerSF.create(str(SFACE_PATH), "")

    def decode_image(self, image_bytes: bytes) -> np.ndarray:
        """Decode raw image bytes to BGR numpy array, respecting EXIF orientation."""
        pil_img = Image.open(io.BytesIO(image_bytes))
        pil_img = ImageOps.exif_transpose(pil_img)
        rgb = pil_img.convert("RGB")
        arr = np.array(rgb)
        return cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)

    def detect_and_extract(
        self, image_bgr: np.ndarray
    ) -> Tuple[Optional[List[float]], List[Dict[str, Any]]]:
        """
        Detect faces in a BGR image and return:
        - primary_embedding: 128-D normalized float list for the largest detected face (or None)
        - faces_meta: list of dicts with bbox [x, y, w, h] and detection score
        """
        self._load()
        h, w = image_bgr.shape[:2]

        # Resize very large images for fast & accurate YuNet detection
        max_dim = 1024
        scale = 1.0
        work_img = image_bgr
        if max(h, w) > max_dim:
            scale = max_dim / float(max(h, w))
            work_img = cv2.resize(
                image_bgr,
                (int(w * scale), int(h * scale)),
                interpolation=cv2.INTER_AREA,
            )

        wh, ww = work_img.shape[:2]
        self._detector.setInputSize((ww, wh))
        _, faces = self._detector.detect(work_img)

        if faces is None or len(faces) == 0:
            return None, []

        faces_meta: List[Dict[str, Any]] = []
        best_idx = 0
        best_area = -1.0

        for idx, face in enumerate(faces):
            fx, fy, fw, fh = face[0], face[1], face[2], face[3]
            score = float(face[14])
            area = float(fw * fh)
            if area > best_area:
                best_area = area
                best_idx = idx
            faces_meta.append(
                {
                    "bbox": [
                        round(float(fx / scale), 1),
                        round(float(fy / scale), 1),
                        round(float(fw / scale), 1),
                        round(float(fh / scale), 1),
                    ],
                    "detection_score": round(score, 4),
                    "image_width": w,
                    "image_height": h,
                }
            )

        primary_face = faces[best_idx]
        aligned = self._recognizer.alignCrop(work_img, primary_face)
        feature = self._recognizer.feature(aligned)
        vec = feature.flatten().astype(np.float32)
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm

        return vec.tolist(), faces_meta

    @staticmethod
    def cosine_similarity(emb_a: List[float], emb_b: List[float]) -> float:
        a = np.asarray(emb_a, dtype=np.float32)
        b = np.asarray(emb_b, dtype=np.float32)
        na = np.linalg.norm(a)
        nb = np.linalg.norm(b)
        if na == 0 or nb == 0:
            return 0.0
        return float(np.dot(a, b) / (na * nb))

    @staticmethod
    def similarity_to_confidence_pct(similarity: float) -> float:
        """
        Map SFace cosine similarity to 0..99.9% confidence.
        Calibrated for 1:N search so similarity 0.60 == 80.0% (minimum match)
        and similarity >= 0.88 == 99.9%.
        """
        if similarity <= 0.15:
            return 0.0
        if similarity < 0.60:
            # 0.15..0.60 -> 0%..79.9%
            pct = ((similarity - 0.15) / (0.60 - 0.15)) * 79.9
            return round(max(0.0, min(79.9, pct)), 1)
        # 0.60..0.88 -> 80.0%..99.9%
        pct = 80.0 + ((similarity - 0.60) / (0.88 - 0.60)) * 19.9
        return round(max(80.0, min(99.9, pct)), 1)

    def find_matches(
        self,
        query_embedding: List[float],
        candidates: List[Tuple[int, str]],
        threshold: float = DEFAULT_COSINE_THRESHOLD,
        min_confidence: float = DEFAULT_MIN_CONFIDENCE,
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        """
        Compare query_embedding against (resident_id, json_embedding) candidates.
        Requires both sim >= threshold (0.60) and confidence >= min_confidence (80%),
        plus a uniqueness margin (top1 - top2 >= 0.05) when sim < 0.72.
        """
        q = np.asarray(query_embedding, dtype=np.float32)
        qn = np.linalg.norm(q)
        if qn == 0:
            return []
        q = q / qn

        all_scores: List[Tuple[float, int]] = []
        for resident_id, emb_json in candidates:
            if not emb_json:
                continue
            try:
                emb = np.asarray(json.loads(emb_json), dtype=np.float32)
            except Exception:
                continue
            en = np.linalg.norm(emb)
            if en == 0:
                continue
            sim = float(np.dot(q, emb / en))
            all_scores.append((sim, resident_id))

        all_scores.sort(key=lambda x: x[0], reverse=True)
        if not all_scores:
            return []

        top1_sim = all_scores[0][0]
        top2_sim = all_scores[1][0] if len(all_scores) > 1 else 0.0
        # Reject ambiguous ties unless similarity is very high
        if top1_sim < 0.72 and (top1_sim - top2_sim) < 0.05:
            return []

        scored: List[Dict[str, Any]] = []
        for sim, resident_id in all_scores[:top_k]:
            conf = self.similarity_to_confidence_pct(sim)
            if sim >= threshold and conf >= min_confidence:
                scored.append(
                    {
                        "resident_id": resident_id,
                        "similarity": round(sim, 4),
                        "confidence": conf,
                    }
                )
        return scored


face_engine = FaceEngine()

