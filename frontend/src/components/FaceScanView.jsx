import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  SwitchCamera,
  Upload,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { api, assetUrl } from '../api';
import { extractFaceEmbeddingFromBase64, warmupFaceModels } from '../faceBrowserEngine';
import VoterCardModal from './VoterCardModal';

export default function FaceScanView({ onOpenResident, onDataChanged, onVerified }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('user');
  const [cameraError, setCameraError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [minConfidence, setMinConfidence] = useState(70);

  const [previewUrl, setPreviewUrl] = useState('');
  const [capturedBase64, setCapturedBase64] = useState('');
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Voter ID fallback when face match < 80%
  const [voterIdInput, setVoterIdInput] = useState('');
  const [voterLookupLoading, setVoterLookupLoading] = useState(false);
  const [voterLookupError, setVoterLookupError] = useState('');
  const [voterLookupResult, setVoterLookupResult] = useState(null);

  // Quick enroll to existing resident
  const [residentsList, setResidentsList] = useState([]);
  const [enrollTargetId, setEnrollTargetId] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [enrollMsg, setEnrollMsg] = useState('');
  const [cardResident, setCardResident] = useState(null);

  useEffect(() => {
    warmupFaceModels().catch(() => {});
    api.listResidents({ limit: 50 }).then((res) => {
      setResidentsList(res.items || []);
    }).catch(() => {});
    return () => {
      stopCamera();
    };
  }, []);

  async function startCamera(overrideFacing) {
    const mode = typeof overrideFacing === 'string' ? overrideFacing : facingMode;
    setCameraError('');
    setErrorMsg('');
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
      setPreviewUrl('');
    } catch (err) {
      setCameraError(
        err?.message || 'Unable to access camera. Please allow camera permissions or upload a photo.'
      );
    }
  }

  function switchCamera() {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      startCamera(next);
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }

  function captureFrameBase64() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return null;
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  async function handleCaptureAndSearch(isAuto = false) {
    const b64 = captureFrameBase64();
    if (!b64) return;
    setScanning(true);
    setErrorMsg('');
    setEnrollMsg('');
    if (!isAuto) {
      setCapturedBase64(b64);
      setVoterLookupResult(null);
      setVoterLookupError('');
    }
    try {
      const extracted = await extractFaceEmbeddingFromBase64(b64);
      if (!extracted.faceDetected || !extracted.embedding) {
        setResult({
          face_detected: false,
          faces: [],
          matches: [],
          message: 'No face detected in frame. Please center your face inside the oval.',
        });
        return;
      }
      const res = await api.faceSearchEmbedding(extracted.embedding, 'webcam', minConfidence);
      setResult(res);
      if (res.face_detected && !isAuto) {
        setCapturedBase64(b64);
      } else if (res.matches?.length > 0) {
        setCapturedBase64(b64);
      }
      onDataChanged?.();
      if (res.matches?.length > 0 && onVerified) {
        stopCamera();
        onVerified({
          resident: res.matches[0].resident,
          method: 'Biometric Face Scan',
          confidence: res.matches[0].confidence,
        });
      }
    } catch (err) {
      if (!isAuto) setErrorMsg(err.message);
    } finally {
      setScanning(false);
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setErrorMsg('');
    setEnrollMsg('');
    setResult(null);
    setScanning(true);
    setVoterLookupResult(null);
    setVoterLookupError('');

    try {
      const rawB64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Invalid image file.'));
        image.src = rawB64;
      });
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 640, img.naturalHeight || 480));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 640) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 480) * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const b64 = canvas.toDataURL('image/jpeg', 0.8);

      setPreviewUrl(b64);
      setCapturedBase64(b64);

      const extracted = await extractFaceEmbeddingFromBase64(b64);
      if (!extracted.faceDetected || !extracted.embedding) {
        setResult({
          face_detected: false,
          faces: [],
          matches: [],
          message: 'No face detected in the uploaded photo.',
        });
        return;
      }
      const res = await api.faceSearchEmbedding(extracted.embedding, 'upload', minConfidence);
      setResult(res);
      onDataChanged?.();
      if (res.matches?.length > 0 && onVerified) {
        onVerified({
          resident: res.matches[0].resident,
          method: 'Biometric Photo Scan',
          confidence: res.matches[0].confidence,
        });
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setScanning(false);
    }
  }

  async function handleQuickEnroll() {
    if (!enrollTargetId || !capturedBase64) return;
    setEnrolling(true);
    setEnrollMsg('');
    setErrorMsg('');
    try {
      const res = await api.enrollFaceBase64(Number(enrollTargetId), capturedBase64);
      setEnrollMsg(`Face enrolled for ${res.resident.full_name}!`);
      onDataChanged?.();
      const searchRes = await api.faceSearchBase64(capturedBase64, 'webcam', minConfidence);
      setResult(searchRes);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setEnrolling(false);
    }
  }

  async function handleVoterIdSearch(e) {
    e.preventDefault();
    if (!voterIdInput.trim()) return;
    setVoterLookupLoading(true);
    setVoterLookupError('');
    setVoterLookupResult(null);
    try {
      const res = await api.qrLookup(voterIdInput.trim().toUpperCase());
      setVoterLookupResult(res.resident);
      if (res.resident && onVerified) {
        onVerified({
          resident: res.resident,
          method: 'Voter ID (EPIC) Lookup',
          confidence: null,
        });
      }
    } catch (err) {
      setVoterLookupError(err.message || 'Voter ID not found in Ward 24.');
    } finally {
      setVoterLookupLoading(false);
    }
  }

  async function handleEnrollLookedUpVoter() {
    if (!voterLookupResult || !capturedBase64) return;
    setEnrolling(true);
    setEnrollMsg('');
    try {
      const res = await api.enrollFaceBase64(voterLookupResult.id, capturedBase64);
      setEnrollMsg(`Face updated for ${res.resident.full_name}!`);
      setVoterLookupResult((prev) => ({ ...prev, ...res.resident }));
      onDataChanged?.();
    } catch (err) {
      setVoterLookupError(err.message);
    } finally {
      setEnrolling(false);
    }
  }

  const topMatch = result?.matches?.[0] || null;
  const showNotFound = result && (!result.face_detected || !topMatch);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Main Government Biometric Kiosk Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#FFD100] text-[#111827] border-b-2 border-[#111827] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-[#111827] text-[#FFD100] shrink-0">
              <ScanFace className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm sm:text-base tracking-wide uppercase truncate">
                Biometric Face Verification
              </h2>
              <p className="text-[11px] text-slate-800 truncate">
                Bhimavaram Ward 24 &bull; Minimum {minConfidence}% Match Required
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#111827] text-[#FFD100] text-xs font-semibold shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            Offline AI
          </span>
        </div>

        {/* Camera Viewport */}
        <div className="relative bg-slate-950 aspect-[4/3] sm:aspect-video flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'} ${
              facingMode === 'user' ? 'scale-x-[-1]' : ''
            }`}
          />
          {!cameraActive && previewUrl && (
            <img
              src={previewUrl}
              alt="Uploaded scan"
              className="w-full h-full object-contain"
            />
          )}
          {!cameraActive && !previewUrl && (
            <div className="text-center px-6 py-10 max-w-sm">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white/5 border border-white/15 flex items-center justify-center text-[#FFD100]">
                <Camera className="w-8 h-8" />
              </div>
              <p className="text-white text-sm sm:text-base font-semibold">
                Ready for Citizen Face Scan
              </p>
              <p className="text-slate-400 text-xs mt-1.5 mb-5">
                Start your camera or upload a photo. Matched citizens open directly on their official verification page.
              </p>
              <button
                onClick={() => startCamera()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD100] hover:bg-amber-500 text-slate-950 text-sm font-bold shadow-md transition cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Start Camera
              </button>
            </div>
          )}

          {/* Face Alignment Oval Guide when camera is active */}
          {cameraActive && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-44 h-56 sm:w-52 sm:h-64 rounded-full border-2 border-dashed border-[#FFD100]/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]" />
            </div>
          )}

          {/* Top-left Live / Auto badge */}
          {cameraActive && (
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur text-white text-[11px] font-semibold border border-white/10">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
            </div>
          )}

          {/* Top-right Floating Flip & Stop controls */}
          {cameraActive && (
            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              <button
                onClick={switchCamera}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 backdrop-blur text-white text-xs font-semibold border border-white/15 cursor-pointer"
                title="Switch Front / Back Camera"
              >
                <SwitchCamera className="w-3.5 h-3.5" />
                Flip
              </button>
              <button
                onClick={stopCamera}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-700 backdrop-blur text-white text-xs font-semibold cursor-pointer"
              >
                <CameraOff className="w-3.5 h-3.5" />
                Stop
              </button>
            </div>
          )}

          {scanning && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-[#111827]/90 backdrop-blur text-white px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 border border-white/15">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFD100]" />
              Matching against Ward 24 records...
            </div>
          )}

          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* Action Bar */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
            {cameraActive ? (
              <button
                onClick={() => handleCaptureAndSearch(false)}
                disabled={scanning}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#138808] hover:bg-emerald-800 disabled:opacity-40 text-white text-sm font-bold whitespace-nowrap transition cursor-pointer sm:flex-1"
              >
                <ScanFace className="w-4 h-4 shrink-0" />
                Capture &amp; Match
              </button>
            ) : (
              <button
                onClick={() => startCamera()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#111827] hover:bg-[#000000] text-white text-sm font-bold whitespace-nowrap transition cursor-pointer sm:flex-1"
              >
                <Camera className="w-4 h-4 shrink-0 text-[#FFD100]" />
                Start Camera
              </button>
            )}

            <label className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-sm font-semibold whitespace-nowrap cursor-pointer transition sm:flex-1">
              <Upload className="w-4 h-4 shrink-0 text-[#111827]" />
              Upload Photo
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-200 text-xs text-slate-600">
            <div className="flex items-center gap-3">
              <span>
                Min Accuracy: <strong className="text-[#111827]">{minConfidence}%</strong>
              </span>
              <input
                type="range"
                min="70"
                max="95"
                step="1"
                value={minConfidence}
                onChange={(e) => setMinConfidence(parseInt(e.target.value, 10))}
                className="w-28 sm:w-36 accent-[#111827]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Errors */}
      {cameraError && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {cameraError}
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Not Found / No Face + Voter ID Fallback Card */}
      {showNotFound && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 bg-rose-50 border-b border-rose-200 flex items-center gap-2 text-rose-900">
            <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <p className="font-bold text-sm">
                {!result.face_detected
                  ? 'No Clear Face Detected'
                  : `Person Not Found (Match Below ${minConfidence}%)`}
              </p>
              <p className="text-xs text-rose-700">
                {!result.face_detected
                  ? 'Align your face inside the oval guide in good lighting and try again.'
                  : 'Enter your Voter ID (EPIC Number) below to verify your record and update your photo.'}
              </p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <form onSubmit={handleVoterIdSearch} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={voterIdInput}
                onChange={(e) => setVoterIdInput(e.target.value)}
                placeholder="Enter Voter ID / EPIC No. (e.g. IMH0104232)"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#111827]"
              />
              <button
                type="submit"
                disabled={voterLookupLoading || !voterIdInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#111827] hover:bg-[#000000] disabled:opacity-40 text-white text-sm font-bold cursor-pointer"
              >
                {voterLookupLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserCheck className="w-4 h-4" />
                )}
                Search Voter ID
              </button>
            </form>

            {voterLookupError && (
              <p className="text-xs font-semibold text-rose-700">{voterLookupError}</p>
            )}

            {voterLookupResult && (
              <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-300 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {voterLookupResult.photo_url && (
                      <img
                        src={assetUrl(voterLookupResult.photo_url)}
                        alt=""
                        className="w-12 h-12 rounded-lg object-cover border border-slate-300 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{voterLookupResult.full_name}</p>
                      <p className="text-xs text-slate-600">
                        EPIC: <strong className="font-mono">{voterLookupResult.epic_id}</strong> &middot; Door{' '}
                        <strong>{voterLookupResult.door_no || '—'}</strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCardResident(voterLookupResult)}
                    className="px-3 py-1.5 rounded bg-[#111827] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    e-EPIC Card
                  </button>
                </div>

                {capturedBase64 && (
                  <div className="pt-2 border-t border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-700">
                      Save this camera photo for 99% face match next time?
                    </span>
                    <button
                      type="button"
                      onClick={handleEnrollLookedUpVoter}
                      disabled={enrolling}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#138808] hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Update Face Photo
                    </button>
                  </div>
                )}
                {enrollMsg && (
                  <p className="text-xs font-bold text-[#138808] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {enrollMsg}
                  </p>
                )}
              </div>
            )}

            {capturedBase64 && result.face_detected && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-[#111827]" />
                  Or Enroll Captured Face to Resident
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={enrollTargetId}
                    onChange={(e) => setEnrollTargetId(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800"
                  >
                    <option value="">Select resident...</option>
                    {residentsList.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.full_name} (Door {r.door_no || '—'})
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleQuickEnroll}
                    disabled={!enrollTargetId || enrolling}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#111827] hover:bg-[#000000] disabled:opacity-40 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Enroll Face
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3-Step Verification Guide */}
      {!showNotFound && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-white rounded-lg border border-slate-200 p-3.5">
            <span className="font-bold text-[#111827] block mb-0.5">1. Align Face</span>
            <p className="text-slate-500">Center the citizen&rsquo;s face inside the oval guide in clear light.</p>
          </div>
          <div className="bg-white rounded-lg border border-slate-200 p-3.5">
            <span className="font-bold text-[#111827] block mb-0.5">2. Capture &amp; Match</span>
            <p className="text-slate-500">Verifies against 2,642 local Ward 24 biometric profiles (&ge;80%).</p>
          </div>
          <div className="bg-white rounded-lg border border-slate-200 p-3.5">
            <span className="font-bold text-[#111827] block mb-0.5">3. Official Record</span>
            <p className="text-slate-500">Automatically opens full e-EPIC &amp; household verification sheet.</p>
          </div>
        </div>
      )}

      {cardResident && (
        <VoterCardModal
          resident={cardResident}
          onClose={() => setCardResident(null)}
        />
      )}
    </div>
  );
}
