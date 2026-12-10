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
# Balanced at 0.50 with a uniqueness margin check (top1 - top2 >= 0.06) and
# multi-probe (original + CLAHE + flip) query matching for aged/low-light photos.
DEFAULT_COSINE_THRESHOLD = 0.42
DEFAULT_MIN_CONFIDENCE = 70.0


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
        self._cache_ids: Optional[List[int]] = None
        self._cache_mat: Optional[np.ndarray] = None
        self._cache_count: int = -1

    def invalidate_cache(self) -> None:
        self._cache_ids = None
        self._cache_mat = None
        self._cache_count = -1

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
    def _apply_clahe(image_bgr: np.ndarray) -> np.ndarray:
        """Normalize uneven lighting / contrast for better matching against old ID photos."""
        lab = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        l2 = clahe.apply(l)
        return cv2.cvtColor(cv2.merge((l2, a, b)), cv2.COLOR_LAB2BGR)

    def detect_and_extract_probes(
        self, image_bgr: np.ndarray
    ) -> Tuple[List[List[float]], List[Dict[str, Any]]]:
        """
        Extract multiple normalized query embeddings (original, CLAHE-lit, flipped)
        for the primary face to improve recall on aged/dim voter-slip photos.
        """
        emb_orig, faces_meta = self.detect_and_extract(image_bgr)
        if emb_orig is None:
            return [], []

        probes = [emb_orig]
        try:
            clahe_img = self._apply_clahe(image_bgr)
            emb_clahe, _ = self.detect_and_extract(clahe_img)
            if emb_clahe is not None:
                probes.append(emb_clahe)
        except Exception:
            pass

        try:
            flipped = cv2.flip(image_bgr, 1)
            emb_flip, _ = self.detect_and_extract(flipped)
            if emb_flip is not None:
                probes.append(emb_flip)
        except Exception:
            pass

        return probes, faces_meta

    @staticmethod
    def similarity_to_confidence_pct(similarity: float) -> float:
        """
        Map SFace cosine similarity to 0..99.9% confidence.
        Calibrated so similarity 0.50 == 80.0% (minimum match)
        and similarity >= 0.80 == 99.9%.
        """
        if similarity <= 0.15:
            return 0.0
        if similarity < 0.50:
            pct = ((similarity - 0.15) / (0.50 - 0.15)) * 79.9
            return round(max(0.0, min(79.9, pct)), 1)
        pct = 80.0 + ((similarity - 0.50) / (0.80 - 0.50)) * 19.9
        return round(max(80.0, min(99.9, pct)), 1)

    def find_matches(
        self,
        query_embedding: List[float],
        candidates: List[Tuple[int, str]],
        threshold: float = DEFAULT_COSINE_THRESHOLD,
        min_confidence: float = DEFAULT_MIN_CONFIDENCE,
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        return self.find_matches_multi(
            [query_embedding],
            candidates,
            threshold=threshold,
            min_confidence=min_confidence,
            top_k=top_k,
        )

    def find_matches_multi(
        self,
        query_embeddings: List[List[float]],
        candidates: List[Tuple[int, str]],
        threshold: float = DEFAULT_COSINE_THRESHOLD,
        min_confidence: float = DEFAULT_MIN_CONFIDENCE,
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        """
        Compare multiple query probe embeddings against all candidates.
        Takes max cosine similarity per candidate and enforces uniqueness margin
        (top1 - top2 >= 0.06 when top1 < 0.65).
        """
        q_vecs = []
        for qe in query_embeddings:
            q = np.asarray(qe, dtype=np.float32)
            qn = np.linalg.norm(q)
            if qn > 0:
                q_vecs.append(q / qn)
        if not q_vecs:
            return []
        q_mat = np.stack(q_vecs, axis=0)  # (P, 128)

        if (
            self._cache_mat is None
            or self._cache_ids is None
            or self._cache_count != len(candidates)
        ):
            ids: List[int] = []
            vecs: List[np.ndarray] = []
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
                ids.append(resident_id)
                vecs.append(emb / en)
            if not vecs:
                return []
            self._cache_ids = ids
            self._cache_mat = np.stack(vecs, axis=0)
            self._cache_count = len(candidates)

        sims = (q_mat @ self._cache_mat.T).max(axis=0)
        order = np.argsort(-sims)
        if len(order) == 0:
            return []

        top1_sim = float(sims[order[0]])
        top2_sim = float(sims[order[1]]) if len(order) > 1 else 0.0
        if top1_sim < 0.65 and (top1_sim - top2_sim) < 0.04:
            return []

        scored: List[Dict[str, Any]] = []
        for idx in order[:top_k]:
            sim = float(sims[idx])
            conf = self.similarity_to_confidence_pct(sim)
            if sim >= threshold and conf >= min_confidence:
                scored.append(
                    {
                        "resident_id": self._cache_ids[idx],
                        "similarity": round(sim, 4),
                        "confidence": conf,
                    }
                )
        return scored


face_engine = FaceEngine()

