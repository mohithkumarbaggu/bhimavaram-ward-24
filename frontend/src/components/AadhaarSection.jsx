import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Loader2, Upload } from 'lucide-react';
import { api, assetUrl } from '../api';

export function fileToBase64(file, maxDim = 1100, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || 800;
        const h = img.naturalHeight || 600;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function AadhaarUploadFields({
  epicOrId,
  aadhaarNumber,
  onAadhaarNumberChange,
  frontPreview,
  backPreview,
  onSelectFile,
}) {
  return (
    <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/90 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-amber-700" />
          Aadhaar Details (Voter ID: <span className="font-mono">{epicOrId}</span>)
        </h4>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Full Aadhaar Number (12 Digits)
        </label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={14}
          value={aadhaarNumber}
          onChange={(e) => onAadhaarNumberChange(e.target.value.replace(/[^\d\s]/g, ''))}
          placeholder="e.g. 123456789012"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Aadhaar Front Photo</span>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-[#FFD100] text-[11px] font-bold cursor-pointer hover:bg-slate-800">
              <Upload className="w-3 h-3" />
              {frontPreview ? 'Change' : 'Upload'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => onSelectFile('front', e.target.files?.[0])}
              />
            </label>
          </div>
          {frontPreview ? (
            <img
              src={frontPreview}
              alt="Aadhaar Front"
              className="w-full h-28 object-cover rounded-lg border border-slate-200"
            />
          ) : (
            <div className="w-full h-28 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
              No front photo uploaded
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Aadhaar Back Photo</span>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-[#FFD100] text-[11px] font-bold cursor-pointer hover:bg-slate-800">
              <Upload className="w-3 h-3" />
              {backPreview ? 'Change' : 'Upload'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => onSelectFile('back', e.target.files?.[0])}
              />
            </label>
          </div>
          {backPreview ? (
            <img
              src={backPreview}
              alt="Aadhaar Back"
              className="w-full h-28 object-cover rounded-lg border border-slate-200"
            />
          ) : (
            <div className="w-full h-28 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
              No back photo uploaded
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AadhaarSection({ resident, onUpdated }) {
  const [aadhaarNumber, setAadhaarNumber] = useState(resident?.aadhaar_number || '');
  const [frontPreview, setFrontPreview] = useState(
    resident?.aadhaar_front_url ? assetUrl(resident.aadhaar_front_url) : ''
  );
  const [backPreview, setBackPreview] = useState(
    resident?.aadhaar_back_url ? assetUrl(resident.aadhaar_back_url) : ''
  );
  const [frontBase64, setFrontBase64] = useState('');
  const [backBase64, setBackBase64] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setAadhaarNumber(resident?.aadhaar_number || '');
    setFrontPreview(resident?.aadhaar_front_url ? assetUrl(resident.aadhaar_front_url) : '');
    setBackPreview(resident?.aadhaar_back_url ? assetUrl(resident.aadhaar_back_url) : '');
    setFrontBase64('');
    setBackBase64('');
    setStatusMsg('');
    setErrorMsg('');
  }, [resident?.id]);

  async function handleFileSelect(side, file) {
    if (!file) return;
    const b64 = await fileToBase64(file);
    if (side === 'front') {
      setFrontBase64(b64);
      setFrontPreview(b64);
    } else {
      setBackBase64(b64);
      setBackPreview(b64);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    const digits = aadhaarNumber.replace(/\D/g, '');
    if (digits && digits.length !== 12) {
      setErrorMsg('Please enter a valid 12-digit Aadhaar number.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.saveAadhaar(resident.id, {
        aadhaar_number: digits,
        front_base64: frontBase64 || undefined,
        back_base64: backBase64 || undefined,
      });
      setStatusMsg(`Saved to Voter ID ${res.resident?.epic_id || resident.id}.`);
      setFrontBase64('');
      setBackBase64('');
      if (res.resident?.aadhaar_front_url) setFrontPreview(assetUrl(res.resident.aadhaar_front_url));
      if (res.resident?.aadhaar_back_url) setBackPreview(assetUrl(res.resident.aadhaar_back_url));
      onUpdated?.(res.resident);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="p-4 sm:p-5 rounded-2xl bg-amber-50/50 border border-amber-200/90 space-y-4 print:hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-amber-700" />
          Aadhaar Details (Voter ID: <span className="font-mono">{resident?.epic_id || `#${resident?.id}`}</span>)
        </h4>
        {resident?.aadhaar_number && (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
            12-Digit Linked
          </span>
        )}
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Full Aadhaar Number (12 Digits)
        </label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={14}
          value={aadhaarNumber}
          onChange={(e) => setAadhaarNumber(e.target.value.replace(/[^\d\s]/g, ''))}
          placeholder="e.g. 123456789012"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Front Side */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Aadhaar Front Photo</span>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-[#FFD100] text-[11px] font-bold cursor-pointer hover:bg-slate-800">
              <Upload className="w-3 h-3" />
              {frontPreview ? 'Change' : 'Upload'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileSelect('front', e.target.files?.[0])}
              />
            </label>
          </div>
          {frontPreview ? (
            <img
              src={frontPreview}
              alt="Aadhaar Front"
              className="w-full h-32 object-cover rounded-lg border border-slate-200"
            />
          ) : (
            <div className="w-full h-32 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
              No front photo uploaded
            </div>
          )}
        </div>

        {/* Back Side */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Aadhaar Back Photo</span>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-[#FFD100] text-[11px] font-bold cursor-pointer hover:bg-slate-800">
              <Upload className="w-3 h-3" />
              {backPreview ? 'Change' : 'Upload'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileSelect('back', e.target.files?.[0])}
              />
            </label>
          </div>
          {backPreview ? (
            <img
              src={backPreview}
              alt="Aadhaar Back"
              className="w-full h-32 object-cover rounded-lg border border-slate-200"
            />
          ) : (
            <div className="w-full h-32 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
              No back photo uploaded
            </div>
          )}
        </div>
      </div>

      {errorMsg && <p className="text-xs font-semibold text-rose-700">{errorMsg}</p>}
      {statusMsg && (
        <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {statusMsg}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFD100] hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-bold cursor-pointer transition"
      >
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
        Save Aadhaar Number &amp; Photos
      </button>
    </form>
  );
}

