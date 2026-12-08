import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  QrCode,
  Search,
  SwitchCamera,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { api, assetUrl } from '../api';
import VoterCardModal from './VoterCardModal';

export default function QrScannerView({ onOpenResident, onVerified }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [lastScannedRaw, setLastScannedRaw] = useState('');
  const [matchedResident, setMatchedResident] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCardModal, setShowCardModal] = useState(false);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  async function startCamera(overrideFacing) {
    const mode = typeof overrideFacing === 'string' ? overrideFacing : facingMode;
    setCameraError('');
    setErrorMsg('');
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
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
        await videoRef.current.play();
      }
      setCameraActive(true);
      scanLoop();
    } catch (err) {
      setCameraError(err?.message || 'Unable to access camera for QR scanning.');
    }
  }

  function switchCamera() {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      startCamera(next);
    }
  }

  function stopCamera() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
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

  function scanLoop() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert',
      });
      if (code && code.data && code.data !== lastScannedRaw) {
        setLastScannedRaw(code.data);
        lookupQr(code.data);
        stopCamera();
        return;
      }
    }
    rafRef.current = requestAnimationFrame(scanLoop);
  }

  async function handleQrImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setErrorMsg('');
    setMatchedResident(null);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      if (code && code.data) {
        setLastScannedRaw(code.data);
        lookupQr(code.data);
      } else {
        setErrorMsg('No QR code detected in the uploaded image.');
      }
    };
    img.src = URL.createObjectURL(file);
    e.target.value = '';
  }

  async function lookupQr(codeStr) {
    if (!codeStr.trim()) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.qrLookup(codeStr.trim());
      setMatchedResident(res.resident);
      if (res.resident && onVerified) {
        onVerified({
          resident: res.resident,
          method: 'QR Code Verification',
          confidence: null,
        });
      }
    } catch (err) {
      setMatchedResident(null);
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: QR Camera / Upload / Manual */}
      <div className="lg:col-span-6 space-y-4">
        <div className="bg-white rounded-lg border border-slate-300 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 bg-[#0F3057] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 rounded bg-white/10 text-[#FF9933] shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-xs sm:text-sm uppercase tracking-wide truncate">
                  Ward 24 QR Scanner
                </h2>
                <p className="text-[11px] text-slate-300 truncate">
                  Scan e-EPIC / Ward 24 QR card
                </p>
              </div>
            </div>
            {!cameraActive ? (
              <button
                onClick={() => startCamera()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#FF9933] hover:bg-amber-500 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4 shrink-0" />
                Start QR
              </button>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={switchCamera}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  title="Switch Front / Back Camera"
                >
                  <SwitchCamera className="w-4 h-4 shrink-0" />
                  Flip
                </button>
                <button
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <CameraOff className="w-4 h-4 shrink-0" />
                  Stop
                </button>
              </div>
            )}
          </div>

          <div className="relative bg-slate-950 aspect-video flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            {!cameraActive && (
              <div className="text-center px-6 py-10">
                <QrCode className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-300 text-sm font-medium">QR Scanner Ready</p>
                <p className="text-slate-500 text-xs mt-1">
                  Point your webcam at a Ward 24 QR code or upload a QR PNG below.
                </p>
              </div>
            )}
            {cameraActive && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-48 h-48 border-2 border-emerald-400/80 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-sm font-medium cursor-pointer">
              <Upload className="w-4 h-4" />
              Upload QR Image
              <input
                type="file"
                accept="image/*"
                onChange={handleQrImageUpload}
                className="hidden"
              />
            </label>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                lookupQr(manualCode);
              }}
              className="flex items-center gap-2 flex-1 min-w-[200px]"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or enter EPIC ID (e.g. IMH0104232)"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                Lookup
              </button>
            </form>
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

      {/* Right: Decoded Resident Card */}
      <div className="lg:col-span-6">
        <div className="bg-white rounded-lg border border-slate-300 shadow-2xs p-5 min-h-[420px] flex flex-col">
          <div className="flex items-center justify-between pb-3.5 border-b-2 border-[#0F3057]">
            <h3 className="font-bold text-[#0F3057] text-sm uppercase tracking-wide flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#138808]" />
              QR Citizen Record
            </h3>
            {matchedResident && (
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowCardModal(true)}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  View e-EPIC Card
                </button>
                <button
                  onClick={() => onOpenResident?.(matchedResident.id)}
                  className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
                >
                  Open in Directory &rarr;
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
              Looking up QR record...
            </div>
          ) : !matchedResident ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-slate-400">
              <QrCode className="w-14 h-14 mb-3 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">No QR scanned yet</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Every resident in the Ward Directory has a downloadable QR code. Scan one here to view their full voter and household profile.
              </p>
            </div>
          ) : (
            <div className="pt-4 space-y-5">
              <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 flex items-start gap-4">
                {matchedResident.photo_url ? (
                  <img
                    src={assetUrl(matchedResident.photo_url)}
                    alt={matchedResident.full_name}
                    className="w-20 h-20 rounded-xl object-cover border border-indigo-200 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-white border border-indigo-200 flex items-center justify-center text-slate-400 shrink-0">
                    <User className="w-8 h-8" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <h4 className="text-lg font-bold text-slate-900 truncate">
                    {matchedResident.full_name}
                  </h4>
                  {matchedResident.guardian_name && (
                    <p className="text-xs text-slate-600 mt-0.5">
                      {matchedResident.relation_to_head || matchedResident.guardian_name}
                    </p>
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-700">
                    <div>
                      <span className="text-slate-400">EPIC ID:</span>{' '}
                      <strong className="font-mono">{matchedResident.epic_id || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Door No:</span>{' '}
                      <strong>{matchedResident.door_no || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Booth / Sl:</span>{' '}
                      <strong>
                        {matchedResident.booth_no || '—'} / {matchedResident.serial_no || '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Age / Gender:</span>{' '}
                      <strong>
                        {matchedResident.age || '—'} / {matchedResident.gender || '—'}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="text-center shrink-0">
                  <img
                    src={assetUrl(`/api/residents/${matchedResident.id}/qr`)}
                    alt="Resident QR"
                    className="w-20 h-20 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <a
                    href={assetUrl(`/api/residents/${matchedResident.id}/qr`)}
                    download={`ward24_qr_${matchedResident.epic_id || matchedResident.id}.png`}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline mt-1"
                  >
                    <Download className="w-3 h-3" />
                    Save QR
                  </a>
                </div>
              </div>

              {matchedResident.polling_station && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <span className="text-slate-400 font-medium">Polling Station: </span>
                  {matchedResident.polling_station}
                </div>
              )}

              {matchedResident.family_members?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    Same Door No. Members ({matchedResident.family_members.length})
                  </p>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {matchedResident.family_members.map((m) => (
                      <div
                        key={m.id}
                        onClick={() => onOpenResident?.(m.id)}
                        className="px-3.5 py-2.5 flex items-center justify-between text-xs bg-white hover:bg-slate-50 cursor-pointer"
                      >
                        <div>
                          <span className="font-medium text-slate-800">{m.full_name}</span>
                          <span className="text-slate-400 ml-2">
                            ({m.age || '—'} yrs, {m.gender || '—'})
                          </span>
                        </div>
                        <span className="font-mono text-slate-500">{m.epic_id || '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {showCardModal && matchedResident && (
        <VoterCardModal
          resident={matchedResident}
          onClose={() => setShowCardModal(false)}
        />
      )}
    </div>
  );
}

