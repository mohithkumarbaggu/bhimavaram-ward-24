import * as ort from 'onnxruntime-web';

ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
ort.env.wasm.numThreads = 1;

let yunetSessionPromise = null;
let sfaceSessionPromise = null;

function getYunetSession() {
  if (!yunetSessionPromise) {
    yunetSessionPromise = ort.InferenceSession.create('/models/face_detection_yunet_2023mar.onnx', {
      executionProviders: ['wasm'],
    });
  }
  return yunetSessionPromise;
}

function getSfaceSession() {
  if (!sfaceSessionPromise) {
    sfaceSessionPromise = ort.InferenceSession.create(
      'https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx',
      {
        executionProviders: ['wasm'],
      }
    );
  }
  return sfaceSessionPromise;
}

export async function warmupFaceModels() {
  await Promise.all([getYunetSession(), getSfaceSession()]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function iou(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function nms(dets, iouThresh = 0.3, topK = 20) {
  const sorted = [...dets].sort((a, b) => b.score - a.score);
  const kept = [];
  for (const d of sorted) {
    if (kept.every((k) => iou(k, d) < iouThresh)) {
      kept.push(d);
      if (kept.length >= topK) break;
    }
  }
  return kept;
}

/**
 * Closed-form 2D similarity transform (scale + rotation + translation)
 * mapping src 5-points -> dst 5-points:
 *   x' = a*x - b*y + tx
 *   y' = b*x + a*y + ty
 */
function estimateSimilarity2D(src, dst) {
  const n = src.length;
  let sx = 0, sy = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    sx += src[i][0];
    sy += src[i][1];
    dx += dst[i][0];
    dy += dst[i][1];
  }
  sx /= n;
  sy /= n;
  dx /= n;
  dy /= n;

  let denom = 0;
  let numA = 0;
  let numB = 0;
  for (let i = 0; i < n; i++) {
    const xs = src[i][0] - sx;
    const ys = src[i][1] - sy;
    const xd = dst[i][0] - dx;
    const yd = dst[i][1] - dy;
    denom += xs * xs + ys * ys;
    numA += xs * xd + ys * yd;
    numB += xs * yd - ys * xd;
  }
  const a = denom > 1e-8 ? numA / denom : 1;
  const b = denom > 1e-8 ? numB / denom : 0;
  const tx = dx - (a * sx - b * sy);
  const ty = dy - (b * sx + a * sy);
  return { a, b, tx, ty };
}

const SFACE_REF_PTS = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

function alignCrop112RgbTensor(imgData, imgW, imgH, landmarks) {
  const { a, b, tx, ty } = estimateSimilarity2D(landmarks, SFACE_REF_PTS);
  const det = a * a + b * b;
  const invA = a / det;
  const invB = b / det;

  const size = 112;
  const plane = size * size;
  const tensorData = new Float32Array(3 * plane);
  const rgba = imgData.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ux = x - tx;
      const uy = y - ty;
      const srcX = invA * ux + invB * uy;
      const srcY = -invB * ux + invA * uy;

      const x0 = Math.floor(srcX);
      const y0 = Math.floor(srcY);
      const x1 = x0 + 1;
      const y1 = y0 + 1;
      const fx = srcX - x0;
      const fy = srcY - y0;

      let r = 0, g = 0, bl = 0;
      if (x0 >= 0 && y0 >= 0 && x1 < imgW && y1 < imgH) {
        const i00 = (y0 * imgW + x0) * 4;
        const i10 = (y0 * imgW + x1) * 4;
        const i01 = (y1 * imgW + x0) * 4;
        const i11 = (y1 * imgW + x1) * 4;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        r = rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11;
        g = rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11;
        bl = rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11;
      }

      const p = y * size + x;
      // OpenCV SFace ONNX expects RGB 0..255 channel order
      tensorData[p] = r;
      tensorData[plane + p] = g;
      tensorData[2 * plane + p] = bl;
    }
  }
  return new ort.Tensor('float32', tensorData, [1, 3, size, size]);
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image for face detection.'));
    img.src = src;
  });
}

/**
 * Detect the primary face and extract its L2-normalized 128-d SFace embedding
 * directly in the browser using YuNet + SFace ONNX models.
 * Returns { faceDetected: boolean, embedding: number[] | null, bbox?: number[] }.
 */
export async function extractFaceEmbeddingFromBase64(dataUrl) {
  const img = await loadImageElement(dataUrl);
  const origW = img.naturalWidth || 640;
  const origH = img.naturalHeight || 480;

  // Draw original (up to 640px) for clean bilinear alignment
  const maxWork = 640;
  const workScale = Math.min(1, maxWork / Math.max(origW, origH));
  const workW = Math.max(1, Math.round(origW * workScale));
  const workH = Math.max(1, Math.round(origH * workScale));
  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW;
  workCanvas.height = workH;
  const workCtx = workCanvas.getContext('2d');
  workCtx.drawImage(img, 0, 0, workW, workH);
  const workImgData = workCtx.getImageData(0, 0, workW, workH);

  // Prepare 640x640 letterboxed BGR tensor for YuNet
  const detSize = 640;
  const detScale = Math.min(detSize / workW, detSize / workH);
  const padW = Math.round(workW * detScale);
  const padH = Math.round(workH * detScale);
  const detCanvas = document.createElement('canvas');
  detCanvas.width = detSize;
  detCanvas.height = detSize;
  const detCtx = detCanvas.getContext('2d');
  detCtx.fillStyle = '#000';
  detCtx.fillRect(0, 0, detSize, detSize);
  detCtx.drawImage(workCanvas, 0, 0, padW, padH);
  const detRgba = detCtx.getImageData(0, 0, detSize, detSize).data;

  const detPlane = detSize * detSize;
  const detArr = new Float32Array(3 * detPlane);
  for (let i = 0; i < detPlane; i++) {
    const j = i * 4;
    detArr[i] = detRgba[j + 2]; // B
    detArr[detPlane + i] = detRgba[j + 1]; // G
    detArr[2 * detPlane + i] = detRgba[j]; // R
  }

  const yunet = await getYunetSession();
  const yunetInputName = yunet.inputNames[0];
  const detTensor = new ort.Tensor('float32', detArr, [1, 3, detSize, detSize]);
  const detOutputs = await yunet.run({ [yunetInputName]: detTensor });

  const candidates = [];
  for (const stride of [8, 16, 32]) {
    const cols = Math.floor(detSize / stride);
    const rows = Math.floor(detSize / stride);
    const clsData = detOutputs[`cls_${stride}`].data;
    const objData = detOutputs[`obj_${stride}`].data;
    const bboxData = detOutputs[`bbox_${stride}`].data;
    const kpsData = detOutputs[`kps_${stride}`].data;

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const score = Math.sqrt(clamp01(clsData[idx]) * clamp01(objData[idx]));
        if (score >= 0.45) {
          const bOff = idx * 4;
          const cx = (c + bboxData[bOff]) * stride;
          const cy = (r + bboxData[bOff + 1]) * stride;
          const bw = Math.exp(bboxData[bOff + 2]) * stride;
          const bh = Math.exp(bboxData[bOff + 3]) * stride;
          const x = (cx - bw / 2) / detScale;
          const y = (cy - bh / 2) / detScale;
          const w = bw / detScale;
          const h = bh / detScale;

          const kOff = idx * 10;
          const landmarks = [];
          for (let k = 0; k < 5; k++) {
            landmarks.push([
              ((c + kpsData[kOff + k * 2]) * stride) / detScale,
              ((r + kpsData[kOff + k * 2 + 1]) * stride) / detScale,
            ]);
          }
          candidates.push({ x, y, w, h, score, landmarks });
        }
        idx++;
      }
    }
  }

  const faces = nms(candidates, 0.3, 20);
  if (faces.length === 0) {
    return { faceDetected: false, embedding: null };
  }

  // Pick largest face
  let best = faces[0];
  for (const f of faces) {
    if (f.w * f.h > best.w * best.h) best = f;
  }

  const sfaceTensor = alignCrop112RgbTensor(workImgData, workW, workH, best.landmarks);
  const sface = await getSfaceSession();
  const sfaceInputName = sface.inputNames[0];
  const sfaceOut = await sface.run({ [sfaceInputName]: sfaceTensor });
  const rawVec = sfaceOut[sface.outputNames[0]].data;

  let norm = 0;
  for (let i = 0; i < rawVec.length; i++) norm += rawVec[i] * rawVec[i];
  norm = Math.sqrt(norm);
  const embedding = new Array(rawVec.length);
  for (let i = 0; i < rawVec.length; i++) {
    embedding[i] = norm > 0 ? rawVec[i] / norm : 0;
  }

  return {
    faceDetected: true,
    embedding,
    bbox: [best.x, best.y, best.w, best.h],
    detectionScore: best.score,
  };
}

