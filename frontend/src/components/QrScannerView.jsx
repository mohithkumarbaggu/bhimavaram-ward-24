import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CameraOff,
  QrCode,
  Search,
  ShieldCheck,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { api } from '../api';

export default function QrScannerView({ onVerified }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [lastScannedRaw, setLastScannedRaw] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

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
      if (res.resident && onVerified) {
        onVerified({
          resident: res.resident,
          method: 'QR Code Verification',
          confidence: null,
        });
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Main Government QR Kiosk Card */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-md overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#16686B] text-white border-b-2 border-[#FFD100] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-[#FFD100] text-[#111827] shrink-0 shadow-xs">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm sm:text-base tracking-wide uppercase truncate">
                Digital QR &amp; EPIC Verification
              </h2>
              <p className="text-[11px] text-teal-100 truncate">
                Scan Ward 24 QR card, e-EPIC QR, or enter Voter ID
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 text-[#FFD100] text-xs font-semibold shrink-0 border border-white/15">
            <ShieldCheck className="w-3.5 h-3.5" />
            Instant Lookup
          </span>
        </div>

        {/* Viewport */}
        <div className="relative bg-slate-950 aspect-[4/3] sm:aspect-video flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />
          {!cameraActive && (
            <div className="w-full h-full flex flex-col items-center justify-center text-center px-6 py-8 bg-[radial-gradient(circle_at_center,rgba(255,209,0,0.12)_0%,transparent_65%)]">
              <div className="w-16 h-16 mb-3 rounded-2xl bg-[#FFD100]/10 border border-[#FFD100]/30 flex items-center justify-center text-[#FFD100] shadow-inner">
                <QrCode className="w-8 h-8" />
              </div>
              <p className="text-white text-sm sm:text-base font-bold tracking-tight">
                Ready to Scan Citizen QR Code
              </p>
              <p className="text-slate-400 text-xs mt-1 max-w-xs">
                Tap Start QR Camera below or upload a QR image to look up the citizen.
              </p>
            </div>
          )}

          {/* Crisp QR Target Frame */}
          {cameraActive && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-2xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] relative">
                <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
                  Align QR inside frame
                </span>
              </div>
            </div>
          )}

          {/* Floating Flip & Stop Controls */}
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

          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* Action Bar */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            {!cameraActive && (
              <button
                type="button"
                onClick={() => startCamera()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#16686B] hover:bg-[#125558] text-white text-sm font-bold whitespace-nowrap cursor-pointer transition shadow-xs"
              >
                <Camera className="w-4 h-4 text-[#FFD100]" />
                Start QR Camera
              </button>
            )}
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-teal-50/40 text-slate-800 text-sm font-semibold whitespace-nowrap cursor-pointer transition">
              <Upload className="w-4 h-4 text-[#16686B]" />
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
              className="flex items-center gap-2 flex-1"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or enter Voter ID / EPIC No. (e.g. IMH0104232)"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#16686B]"
              />
              <button
                type="submit"
                disabled={loading || !manualCode.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#111827] hover:bg-[#000000] disabled:opacity-40 text-white text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4" />
                {loading ? 'Checking...' : 'Verify'}
              </button>
            </form>
          </div>
        </div>
      </div>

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

      {/* 3-Step Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-white rounded-lg border border-slate-200 p-3.5">
          <span className="font-bold text-[#111827] block mb-0.5">1. Scan QR Code</span>
          <p className="text-slate-500">Supports both Ward 24 QR cards and official ECI e-EPIC QR codes.</p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-3.5">
          <span className="font-bold text-[#111827] block mb-0.5">2. Or Enter EPIC ID</span>
          <p className="text-slate-500">Type any 10-character Voter ID to verify immediately without a camera.</p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-3.5">
          <span className="font-bold text-[#111827] block mb-0.5">3. Full Citizen Sheet</span>
          <p className="text-slate-500">Opens complete bilingual voter card, polling booth, and family members.</p>
        </div>
      </div>
    </div>
  );
}
