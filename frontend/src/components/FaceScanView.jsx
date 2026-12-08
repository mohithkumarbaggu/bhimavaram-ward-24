import { useEffect, useRef, useState } from 'react';
import {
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
  Users,
  XCircle,
} from 'lucide-react';
import { api, assetUrl } from '../api';
import VoterCardModal from './VoterCardModal';

export default function FaceScanView({ onOpenResident, onDataChanged, onVerified }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const autoTimerRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('user');
  const [cameraError, setCameraError] = useState('');
  const [autoScan, setAutoScan] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [minConfidence, setMinConfidence] = useState(80);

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
    api.listResidents({ limit: 50 }).then((res) => {
      setResidentsList(res.items || []);
    }).catch(() => {});
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (autoScan && cameraActive) {
      autoTimerRef.current = setInterval(() => {
        if (!scanning) {
          handleCaptureAndSearch(true);
        }
      }, 2500);
    } else if (autoTimerRef.current) {
      clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    return () => {
      if (autoTimerRef.current) clearInterval(autoTimerRef.current);
    };
  }, [autoScan, cameraActive, scanning, minConfidence]);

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
    setAutoScan(false);
    if (autoTimerRef.current) {
      clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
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
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.9);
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
      const res = await api.faceSearchBase64(b64, 'webcam', minConfidence);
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

    const reader = new FileReader();
    reader.onload = () => {
      const b64 = String(reader.result || '');
      setPreviewUrl(b64);
      setCapturedBase64(b64);
    };
    reader.readAsDataURL(file);

    setScanning(true);
    setVoterLookupResult(null);
    setVoterLookupError('');
    try {
      const res = await api.faceSearchFile(file, minConfidence);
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
      // Re-run search to show the newly enrolled match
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Live Camera / Upload */}
      <div className="lg:col-span-6 space-y-4">
        <div className="bg-white rounded-lg border border-slate-300 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 bg-[#0F3057] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 rounded bg-white/10 text-[#FF9933] shrink-0">
                <ScanFace className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-xs sm:text-sm uppercase tracking-wide truncate">
                  Live Face Scanner
                </h2>
                <p className="text-[11px] text-slate-300 truncate">
                  Offline YuNet + SFace Verification
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!cameraActive ? (
                <button
                  onClick={() => startCamera()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#FF9933] hover:bg-amber-500 text-slate-950 text-xs font-bold whitespace-nowrap transition cursor-pointer"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  Start Camera
                </button>
              ) : (
                <>
                  <button
                    onClick={switchCamera}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap transition cursor-pointer"
                    title="Switch Front / Back Camera"
                  >
                    <SwitchCamera className="w-4 h-4 shrink-0" />
                    Flip
                  </button>
                  <button
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold whitespace-nowrap transition cursor-pointer"
                  >
                    <CameraOff className="w-4 h-4 shrink-0" />
                    Stop
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Viewport */}
          <div className="relative bg-slate-950 aspect-video flex items-center justify-center overflow-hidden">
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
              <div className="text-center px-6 py-10">
                <Camera className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-300 text-sm font-medium">
                  Camera is off
                </p>
                <p className="text-slate-500 text-xs mt-1">
                  Click &ldquo;Start Camera&rdquo; for live webcam scan or upload a photo below.
                </p>
              </div>
            )}

            {scanning && (
              <div className="absolute top-3 right-3 bg-slate-900/80 backdrop-blur text-white px-3 py-1.5 rounded-full text-xs flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                Scanning...
              </div>
            )}

            {autoScan && cameraActive && (
              <div className="absolute top-3 left-3 bg-emerald-600/90 backdrop-blur text-white px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Auto-Scan Active
              </div>
            )}

            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* Controls */}
          <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => handleCaptureAndSearch(false)}
                disabled={!cameraActive || scanning}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded bg-[#138808] hover:bg-emerald-800 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer"
              >
                <ScanFace className="w-4 h-4 shrink-0" />
                Capture &amp; Match
              </button>

              <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition">
                <Upload className="w-4 h-4 shrink-0" />
                Upload Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {cameraActive && (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoScan}
                  onChange={(e) => setAutoScan(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Auto-scan every 2.5s
              </label>
            )}
          </div>

          {/* Minimum Accuracy Slider */}
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-4 text-xs text-slate-600">
            <span>Minimum Match Accuracy: <strong className="text-[#0F3057]">{minConfidence}%</strong></span>
            <input
              type="range"
              min="80"
              max="95"
              step="1"
              value={minConfidence}
              onChange={(e) => setMinConfidence(parseInt(e.target.value, 10))}
              className="w-44 accent-[#0F3057]"
            />
          </div>
        </div>

        {cameraError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {cameraError}
          </div>
        )}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Right: Match Results */}
      <div className="lg:col-span-6 space-y-4">
        <div className="bg-white rounded-lg border border-slate-300 shadow-2xs p-5 min-h-[420px] flex flex-col">
          <div className="flex items-center justify-between pb-3.5 border-b-2 border-[#0F3057]">
            <h3 className="font-bold text-[#0F3057] text-sm uppercase tracking-wide flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#138808]" />
              Biometric Verification Result
            </h3>
            {result && (
              <span className="text-xs text-slate-500">
                Pool: {result.enrolled_pool_size ?? 0} enrolled faces
              </span>
            )}
          </div>

          {!result ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-slate-400">
              <ScanFace className="w-14 h-14 mb-3 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">
                Ready to scan Ward 24 residents
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Start your webcam or upload a photo to search matching resident records, voter details, and household members.
              </p>
            </div>
          ) : !result.face_detected ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <XCircle className="w-12 h-12 text-amber-500 mb-3" />
              <p className="font-medium text-slate-800">No Face Detected</p>
              <p className="text-xs text-slate-500 mt-1">
                Ensure the person is facing the camera in clear lighting.
              </p>
            </div>
          ) : topMatch ? (
            <div className="pt-4 space-y-5">
              {/* Top Match Card */}
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-4">
                <img
                  src={assetUrl(topMatch.resident.photo_url) || '/placeholder.png'}
                  alt={topMatch.resident.full_name}
                  className="w-20 h-20 rounded-xl object-cover border border-emerald-300 bg-white shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-600 text-white">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {topMatch.confidence}% Match
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setCardResident(topMatch.resident)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                      >
                        e-EPIC Card
                      </button>
                      <button
                        onClick={() => onOpenResident?.(topMatch.resident.id)}
                        className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
                      >
                        Full Profile &rarr;
                      </button>
                    </div>
                  </div>
                  <h4 className="text-lg font-bold text-slate-900 mt-1.5 truncate">
                    {topMatch.resident.full_name}
                  </h4>
                  {topMatch.resident.telugu_name && (
                    <p className="text-sm text-slate-600">{topMatch.resident.telugu_name}</p>
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-700">
                    <div>
                      <span className="text-slate-400">Door No:</span>{' '}
                      <strong>{topMatch.resident.door_no || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Street:</span>{' '}
                      <strong>{topMatch.resident.street_name || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">EPIC ID:</span>{' '}
                      <strong>{topMatch.resident.epic_id || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Booth / Sl:</span>{' '}
                      <strong>
                        {topMatch.resident.booth_no || '—'} / {topMatch.resident.serial_no || '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Phone:</span>{' '}
                      <strong>{topMatch.resident.phone || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Age / Gender:</span>{' '}
                      <strong>
                        {topMatch.resident.age || '—'} / {topMatch.resident.gender || '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Welfare Schemes */}
              {topMatch.resident.welfare_schemes?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Welfare Schemes
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {topMatch.resident.welfare_schemes.map((s) => (
                      <span
                        key={s}
                        className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 text-xs font-medium"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Family Members */}
              {topMatch.resident.family_members?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    Household Members ({topMatch.resident.family_members.length})
                  </p>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {topMatch.resident.family_members.map((m) => (
                      <div
                        key={m.id}
                        className="px-3.5 py-2.5 flex items-center justify-between text-xs bg-white hover:bg-slate-50"
                      >
                        <div>
                          <span className="font-medium text-slate-800">{m.full_name}</span>
                          <span className="text-slate-400 ml-2">
                            ({m.relation_to_head}, {m.age || '—'} yrs)
                          </span>
                        </div>
                        <span className="text-slate-500">{m.epic_id || m.phone || '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Other runner-up matches */}
              {result.matches.length > 1 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Other Possible Matches
                  </p>
                  <div className="space-y-1.5">
                    {result.matches.slice(1).map((m) => (
                      <div
                        key={m.resident.id}
                        onClick={() => onOpenResident?.(m.resident.id)}
                        className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={assetUrl(m.resident.photo_url) || '/placeholder.png'}
                            alt=""
                            className="w-8 h-8 rounded-lg object-cover bg-slate-100"
                          />
                          <div>
                            <p className="font-medium text-slate-800">{m.resident.full_name}</p>
                            <p className="text-slate-400">Door {m.resident.door_no || '—'}</p>
                          </div>
                        </div>
                        <span className="font-semibold text-slate-600">{m.confidence}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-5 space-y-5">
              <div className="p-4 rounded-lg bg-rose-50 border border-rose-300 text-rose-950">
                <p className="font-bold text-sm flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-rose-600" />
                  Not Found (Match Below {minConfidence}%)
                </p>
                <p className="text-xs text-rose-800 mt-1">
                  No Ward 24 resident matched with {minConfidence}% or higher accuracy. Please enter your <strong>Voter ID (EPIC No.)</strong> below to verify your record.
                </p>
              </div>

              {/* Enter Voter ID Fallback */}
              <div className="p-4 rounded-lg border border-slate-300 bg-slate-50 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0F3057]">
                  Enter Your Voter ID (EPIC Number)
                </p>
                <form onSubmit={handleVoterIdSearch} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={voterIdInput}
                    onChange={(e) => setVoterIdInput(e.target.value)}
                    placeholder="e.g. IMH0104232 or GNV3085719"
                    className="flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0F3057]"
                  />
                  <button
                    type="submit"
                    disabled={voterLookupLoading || !voterIdInput.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-[#0F3057] hover:bg-[#0B2545] disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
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
                  <p className="text-xs font-medium text-rose-700">{voterLookupError}</p>
                )}

                {voterLookupResult && (
                  <div className="mt-3 p-4 rounded-lg bg-white border border-emerald-300 space-y-3">
                    <div className="flex items-start gap-3">
                      {voterLookupResult.photo_url && (
                        <img
                          src={assetUrl(voterLookupResult.photo_url)}
                          alt={voterLookupResult.full_name}
                          className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-[#138808] border border-emerald-200">
                            Voter ID Verified
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCardResident(voterLookupResult)}
                              className="text-xs font-semibold px-2.5 py-1 rounded bg-[#0F3057] text-white hover:bg-[#0B2545] cursor-pointer"
                            >
                              e-EPIC Card
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenResident?.(voterLookupResult.id)}
                              className="text-xs font-semibold text-[#0F3057] hover:underline cursor-pointer"
                            >
                              Full Profile &rarr;
                            </button>
                          </div>
                        </div>
                        <h4 className="font-bold text-slate-900 mt-1">{voterLookupResult.full_name}</h4>
                        <p className="text-xs text-slate-600">
                          EPIC: <strong className="font-mono">{voterLookupResult.epic_id}</strong> &middot; Door: <strong>{voterLookupResult.door_no || '—'}</strong> &middot; Booth: <strong>{voterLookupResult.booth_no || '—'}</strong>
                        </p>
                      </div>
                    </div>

                    {capturedBase64 && (
                      <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-600">
                          Link this clear camera photo to improve future face scan accuracy?
                        </span>
                        <button
                          type="button"
                          onClick={handleEnrollLookedUpVoter}
                          disabled={enrolling}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#138808] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Update Face Photo
                        </button>
                      </div>
                    )}
                    {enrollMsg && (
                      <p className="text-xs font-semibold text-[#138808]">{enrollMsg}</p>
                    )}
                  </div>
                )}
              </div>

              {capturedBase64 && (
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
                  <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4 text-[#0F3057]" />
                    Or Enroll Captured Face from Directory List
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={enrollTargetId}
                      onChange={(e) => setEnrollTargetId(e.target.value)}
                      className="flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                    >
                      <option value="">Select resident...</option>
                      {residentsList.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.full_name} (Door {r.door_no || '—'}){r.face_enrolled ? ' [Re-enroll]' : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={handleQuickEnroll}
                      disabled={!enrollTargetId || enrolling}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-[#0F3057] hover:bg-[#0B2545] disabled:opacity-40 text-white text-sm font-medium cursor-pointer"
                    >
                      {enrolling ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                      Enroll Face
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {cardResident && (
        <VoterCardModal
          resident={cardResident}
          onClose={() => setCardResident(null)}
        />
      )}
    </div>
  );
}

