import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Edit3,
  Home,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
  SwitchCamera,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { api, assetUrl } from '../api';
import { AadhaarUploadFields, fileToBase64 } from './AadhaarSection';
import { extractFaceEmbeddingFromBase64 } from '../faceBrowserEngine';

export default function VerifiedCitizenPage({
  resident,
  method = 'Biometric Verification',
  confidence = null,
  isAdmin = true,
  onBack,
  onSelectFamilyMember,
  onResidentUpdated,
}) {
  if (!resident) return null;

  // Pencil Edit Modal State
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [editForm, setEditForm] = useState({});
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [frontPreview, setFrontPreview] = useState('');
  const [backPreview, setBackPreview] = useState('');
  const [frontBase64, setFrontBase64] = useState('');
  const [backBase64, setBackBase64] = useState('');
  const [tdpCardPreview, setTdpCardPreview] = useState('');
  const [tdpCardBase64, setTdpCardBase64] = useState('');

  // Face Retake State
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [camOpen, setCamOpen] = useState(false);
  const [facingMode, setFacingMode] = useState('user');
  const [retakeBusy, setRetakeBusy] = useState(false);
  const [retakeMsg, setRetakeMsg] = useState('');
  const [retakeErr, setRetakeErr] = useState('');

  useEffect(() => {
    return () => stopCam();
  }, []);

  function openEditModal() {
    setEditError('');
    setEditForm({
      full_name: resident.full_name || '',
      telugu_name: resident.telugu_name || '',
      guardian_name: resident.guardian_name || '',
      age: resident.age ?? '',
      gender: resident.gender || 'Male',
      phone: resident.phone || '',
      door_no: resident.door_no || '',
      street_name: resident.street_name || '',
      epic_id: resident.epic_id || '',
      booth_no: resident.booth_no || '',
      serial_no: resident.serial_no || '',
      caste: resident.caste || '',
      note: resident.note || '',
      tdp_member_id: resident.tdp_member_id || '',
    });
    setAadhaarNumber(resident.aadhaar_number || '');
    setFrontPreview(resident.aadhaar_front_url ? assetUrl(resident.aadhaar_front_url) : '');
    setBackPreview(resident.aadhaar_back_url ? assetUrl(resident.aadhaar_back_url) : '');
    setFrontBase64('');
    setBackBase64('');
    setTdpCardPreview(resident.tdp_card_url ? assetUrl(resident.tdp_card_url) : '');
    setTdpCardBase64('');
    setEditing(true);
  }

  async function handleAadhaarFile(side, file) {
    if (!file) return;
    const b64 = await fileToBase64(file);
    if (side === 'front') {
      setFrontBase64(b64);
      setFrontPreview(b64);
    } else if (side === 'tdp') {
      setTdpCardBase64(b64);
      setTdpCardPreview(b64);
    } else {
      setBackBase64(b64);
      setBackPreview(b64);
    }
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    setEditError('');
    const digits = aadhaarNumber.replace(/\D/g, '');
    if (digits && digits.length !== 12) {
      setEditError('Please enter a valid 12-digit Aadhaar number.');
      return;
    }

    setSavingEdit(true);
    try {
      const payload = isAdmin
        ? {
            ...editForm,
            age: editForm.age === '' ? null : Number(editForm.age),
          }
        : {
            phone: editForm.phone,
            caste: editForm.caste,
            note: editForm.note,
            tdp_member_id: editForm.tdp_member_id,
          };

      if (digits !== (resident.aadhaar_number || '')) {
        payload.aadhaar_number = digits;
      }
      if (frontBase64) payload.front_base64 = frontBase64;
      if (backBase64) payload.back_base64 = backBase64;
      if (tdpCardBase64) payload.tdp_card_base64 = tdpCardBase64;
      if (resident.epic_id && !payload.epic_id) payload.epic_id = resident.epic_id;

      const updated = await api.updateResident(resident.id, payload);

      onResidentUpdated?.(updated);
      setEditing(false);
      setSaveSuccessMsg('Updated successfully!');
      setTimeout(() => setSaveSuccessMsg(''), 5000);
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function startCam(overrideMode) {
    const mode = typeof overrideMode === 'string' ? overrideMode : facingMode;
    setRetakeErr('');
    setRetakeMsg('');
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
      setCamOpen(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 60);
    } catch (err) {
      setRetakeErr(err?.message || 'Unable to access camera.');
    }
  }

  function stopCam() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamOpen(false);
  }

  function flipCam() {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (camOpen) startCam(next);
  }

  function compressCanvasToJpeg(source, maxDim = 900, quality = 0.82) {
    const w = source.videoWidth || source.naturalWidth || source.width || 640;
    const h = source.videoHeight || source.naturalHeight || source.height || 480;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  }

  async function captureAndUpdateFace() {
    if (!videoRef.current || !videoRef.current.videoWidth) {
      setRetakeErr('Camera is still loading. Please wait a second and try again.');
      return;
    }
    const b64 = compressCanvasToJpeg(videoRef.current, 900, 0.82);
    stopCam();
    setRetakeBusy(true);
    setRetakeErr('');
    setRetakeMsg('');
    try {
      let emb = null;
      try {
        const extracted = await extractFaceEmbeddingFromBase64(b64);
        if (extracted.faceDetected && extracted.embedding) emb = extracted.embedding;
      } catch {
        // proceed with photo update even if browser model fails
      }
      const res = await api.enrollFaceBase64(resident.id, b64, emb);
      setRetakeMsg('Face photo updated successfully for future scans!');
      if (res.resident) onResidentUpdated?.(res.resident);
    } catch (err) {
      setRetakeErr(err.message || 'Failed to update face photo.');
    } finally {
      setRetakeBusy(false);
    }
  }

  async function handleUploadFaceFile(file) {
    if (!file) return;
    setRetakeBusy(true);
    setRetakeErr('');
    setRetakeMsg('');
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read selected file.'));
        reader.readAsDataURL(file);
      });
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Invalid image file.'));
        image.src = dataUrl;
      });
      const b64 = compressCanvasToJpeg(img, 900, 0.82);
      let emb = null;
      try {
        const extracted = await extractFaceEmbeddingFromBase64(b64);
        if (extracted.faceDetected && extracted.embedding) emb = extracted.embedding;
      } catch {
        // proceed with photo update even if browser model fails
      }
      const res = await api.enrollFaceBase64(resident.id, b64, emb);
      setRetakeMsg('Face photo updated successfully!');
      if (res.resident) onResidentUpdated?.(res.resident);
    } catch (err) {
      setRetakeErr(err.message || 'Failed to update face photo.');
    } finally {
      setRetakeBusy(false);
    }
  }

  const todayStr = new Date()
    .toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    .replace(/\//g, '-');

  const genderDisplay =
    resident.gender === 'Female'
      ? 'స్త్రీ / Female'
      : resident.gender === 'Male'
      ? 'పు / Male'
      : resident.gender || '—';

  const relationText = resident.guardian_name || resident.relation_to_head || '—';
  const relationLabel = resident.relation_to_head?.startsWith('Husband')
    ? 'భర్త పేరు / Husband Name'
    : resident.relation_to_head?.startsWith('Mother')
    ? 'తల్లి పేరు / Mother Name'
    : 'తండ్రి / సంరక్షకుని పేరు / Guardian Name';

  return (
    <div className="space-y-5">
      {/* Top Action Bar (Single Line) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs px-3 py-2 flex items-center justify-between gap-2 print:hidden">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>

        <div className="flex items-center justify-end gap-1.5 shrink-0">
          <button
            onClick={openEditModal}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFD100] hover:bg-amber-400 text-slate-950 text-[11px] sm:text-xs font-extrabold whitespace-nowrap shadow-xs cursor-pointer transition"
            title="Edit Citizen Details"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Edit
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#138808] hover:bg-emerald-800 text-white text-[11px] sm:text-xs font-semibold whitespace-nowrap cursor-pointer transition"
            title="Print / PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <a
            href={assetUrl(`/api/residents/${resident.id}/qr`)}
            download={`ward24_qr_${resident.epic_id || resident.id}.png`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition"
            title="Save QR"
          >
            <Download className="w-3.5 h-3.5" />
            QR
          </a>
        </div>
      </div>

      {/* Official Verification Sheet */}
      {saveSuccessMsg && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs sm:text-sm font-bold shadow-xs print:hidden">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {saveSuccessMsg}
          </span>
          <button
            type="button"
            onClick={() => setSaveSuccessMsg('')}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200 shadow-md overflow-hidden print:border print:shadow-none">
        {/* Verified Citizen Hero Header */}
        <div className="bg-[#111827] text-white border-b-4 border-[#FFD100] px-5 py-4 sm:px-7 sm:py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {resident.photo_url ? (
              <img
                src={assetUrl(resident.photo_url)}
                alt={resident.full_name}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-[#FFD100] shrink-0 bg-slate-800"
              />
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-[#FFD100] shrink-0">
                <User className="w-7 h-7" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-[#FFD100] text-[#111827] font-mono text-[11px] font-extrabold">
                  {resident.epic_id || `ID-${resident.id}`}
                </span>
                <span className="text-[11px] text-slate-300 font-semibold">
                  Booth {resident.booth_no || '—'} &bull; Door {resident.door_no || '—'}
                </span>
              </div>
              <h2 className="text-base sm:text-xl font-extrabold tracking-tight mt-1 truncate">
                {resident.full_name}
              </h2>
              {resident.telugu_name && (
                <p className="text-xs text-slate-300 truncate">{resident.telugu_name}</p>
              )}
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {confidence !== null ? `${confidence}% Match · ${method}` : method}
          </div>
        </div>

        <div className="p-4 sm:p-7 space-y-6">
          {/* Front & Back Official e-EPIC Card */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* FRONT */}
            <div className="rounded-lg border-2 border-amber-300 bg-gradient-to-br from-amber-50/70 via-white to-emerald-50/60 p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-amber-200 pb-2 mb-3">
                <div>
                  <p className="text-[11px] font-bold text-slate-800">భారత ఎన్నికల సంఘం</p>
                  <p className="text-[10px] font-extrabold tracking-wider text-slate-700 uppercase">
                    ELECTION COMMISSION OF INDIA
                  </p>
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-900">
                  {resident.epic_id || 'NO EPIC'}
                </span>
              </div>

              <div className="flex gap-3.5 items-start">
                {resident.photo_url ? (
                  <img
                    src={assetUrl(resident.photo_url)}
                    alt={resident.full_name}
                    className="w-24 h-28 rounded-md object-cover border border-slate-300 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-24 h-28 rounded-md bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                    <User className="w-9 h-9" />
                  </div>
                )}

                <div className="text-xs space-y-1.5 min-w-0 flex-1">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Name / పేరు</span>
                    <span className="font-bold text-slate-900 text-sm break-words block">
                      {resident.full_name}
                    </span>
                    {resident.telugu_name && resident.telugu_name !== resident.full_name && (
                      <span className="text-xs text-slate-700 block">{resident.telugu_name}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">{relationLabel}</span>
                    <span className="font-semibold text-slate-800 break-words">
                      {relationText}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Gender / లింగం</span>
                      <span className="font-semibold text-slate-800">{genderDisplay}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Age / వయస్సు</span>
                      <span className="font-semibold text-slate-800">{resident.age ?? '—'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-amber-200/80 text-center text-[10px] font-semibold text-slate-600">
                e-Electors Photo Identity Card &bull; e-ఓటరు ఫోటోగుర్తింపు కార్డు
              </div>
            </div>

            {/* BACK */}
            <div className="rounded-lg border-2 border-sky-200 bg-gradient-to-br from-sky-50/50 via-white to-amber-50/50 p-4 flex flex-col justify-between">
              <div className="flex gap-3.5 items-start">
                <div className="text-center shrink-0">
                  <img
                    src={assetUrl(`/api/residents/${resident.id}/qr`)}
                    alt="Voter QR"
                    className="w-28 h-28 rounded-md border border-slate-300 bg-white p-1"
                  />
                  <p className="font-mono text-[11px] font-bold text-slate-800 mt-1">
                    {resident.epic_id || `ID-${resident.id}`}
                  </p>
                </div>

                <div className="text-xs space-y-2 flex-1">
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      చిరునామా / Address
                    </span>
                    <p className="font-semibold text-slate-800 leading-relaxed">
                      Door No: {resident.door_no || '—'}, {resident.street_name || 'Ward No. 24'},
                      BHIMAVARAM, WEST GODAVARI, ANDHRA PRADESH - 534202
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Electoral Registration Officer
                    </span>
                    <p className="font-semibold text-slate-800">59 - Bhimavaram (Ward 24)</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Verification Date
                    </span>
                    <p className="font-mono font-semibold text-slate-800">{todayStr}</p>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-sky-200/80 flex items-center justify-between text-[10px] text-slate-500">
                <span>Ward No. {resident.ward_no || '24'} &middot; Bhimavaram</span>
                <span>Booth {resident.booth_no || '24/2'}</span>
              </div>
            </div>
          </div>

          {/* Complete Official Details Table with Pencil Icon */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                Official Citizen &amp; Electoral Roll Details
              </h3>
              <button
                onClick={openEditModal}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-amber-50 text-slate-800 text-xs font-semibold cursor-pointer print:hidden"
                title="Edit Details"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
            </div>
            <div className="divide-y divide-slate-200 text-xs sm:text-sm">
              <DetailRow label="ఓటరు సంఖ్య / EPIC No." value={resident.epic_id || '—'} mono />
              <DetailRow label="క్రమసంఖ్య / Serial No." value={resident.serial_no || '—'} />
              <DetailRow label="పూర్తి పేరు / Full Name" value={resident.full_name} />
              <DetailRow label="తెలుగు పేరు / Telugu Name" value={resident.telugu_name || '—'} />
              <DetailRow label={relationLabel} value={relationText} />
              <DetailRow label="వయస్సు & లింగం / Age & Gender" value={`${resident.age ?? '—'} yrs · ${genderDisplay}`} />
              <DetailRow label="ఇంటి నెం. / Door No." value={resident.door_no || '—'} />
              <DetailRow label="వీధి / Locality" value={resident.street_name || 'Bhimavaram Ward 24'} />
              <DetailRow
                label="నియోజకవర్గం / Assembly Constituency"
                value="59 - Bhimavaram (59 - భీమవరం)"
              />
              <DetailRow
                label="వార్డు & బూత్ నెం. / Ward & Booth"
                value={`Ward ${resident.ward_no || '24'} · Polling Station ${resident.booth_no || '—'}`}
              />
              <DetailRow
                label="పోలింగ్ కేంద్రం / Polling Station Address"
                value={resident.polling_station || 'Bhimavaram Ward 24 Polling Station'}
              />
              <DetailRow label="ఫోన్ / Phone" value={resident.phone || '—'} />
              <DetailRow
                label="ఆధార్ సంఖ్య / Aadhaar No."
                value={resident.aadhaar_number || (resident.aadhaar_last4 ? `XXXX-XXXX-${resident.aadhaar_last4}` : '—')}
                mono
              />
              {(resident.aadhaar_front_url || resident.aadhaar_back_url) && (
                <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center">
                  <div className="sm:col-span-5 text-slate-500 font-semibold">
                    ఆధార్ ఫోటోలు / Aadhaar Photos
                  </div>
                  <div className="sm:col-span-7 flex flex-wrap gap-3">
                    {resident.aadhaar_front_url && (
                      <a href={assetUrl(resident.aadhaar_front_url)} target="_blank" rel="noreferrer" className="block">
                        <img
                          src={assetUrl(resident.aadhaar_front_url)}
                          alt="Aadhaar Front"
                          className="w-36 h-24 object-cover rounded-lg border border-slate-300"
                        />
                        <span className="text-[10px] text-slate-500 block mt-0.5">Front</span>
                      </a>
                    )}
                    {resident.aadhaar_back_url && (
                      <a href={assetUrl(resident.aadhaar_back_url)} target="_blank" rel="noreferrer" className="block">
                        <img
                          src={assetUrl(resident.aadhaar_back_url)}
                          alt="Aadhaar Back"
                          className="w-36 h-24 object-cover rounded-lg border border-slate-300"
                        />
                        <span className="text-[10px] text-slate-500 block mt-0.5">Back</span>
                      </a>
                    )}
                  </div>
                </div>
              )}
              {resident.household?.ration_card_no && (
                <DetailRow
                  label="రేషన్ కార్డ్ / Ration Card"
                  value={`${resident.household.ration_card_type || 'Card'} · ${resident.household.ration_card_no}`}
                />
              )}
              <DetailRow label="కులం / Caste" value={resident.caste || '—'} />
              <DetailRow label="గమనిక / Voter Note" value={resident.note || '—'} />
              <DetailRow
                label="టీడీపీ సభ్యత్వ కార్డు / TDP Membership ID"
                value={resident.tdp_member_id || '—'}
                mono
              />
              {resident.tdp_card_url && (
                <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center">
                  <div className="sm:col-span-5 text-slate-500 font-semibold">
                    టీడీపీ కార్డు ఫోటో / TDP Membership Card
                  </div>
                  <div className="sm:col-span-7">
                    <a href={assetUrl(resident.tdp_card_url)} target="_blank" rel="noreferrer" className="inline-block">
                      <img
                        src={assetUrl(resident.tdp_card_url)}
                        alt="TDP Membership Card"
                        className="w-44 h-28 object-cover rounded-lg border-2 border-[#FFD100]"
                      />
                    </a>
                  </div>
                </div>
              )}
              {resident.welfare_schemes?.length > 0 && (
                <DetailRow
                  label="సంక్షేమ పథకాలు / Welfare Schemes"
                  value={resident.welfare_schemes.join(', ')}
                />
              )}
            </div>
          </div>

          {/* Face Retake / Photo Update Section */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-slate-700" />
                  Face Retake &amp; Photo Update
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  If Face ID did not match earlier, retake a clear photo now to update this voter&rsquo;s profile.
                </p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  resident.face_enrolled
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {resident.face_enrolled ? 'Face Enrolled' : 'Not Enrolled'}
              </span>
            </div>

            {camOpen ? (
              <div className="space-y-3">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full max-w-md rounded-xl bg-black aspect-video object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={captureAndUpdateFace}
                    disabled={retakeBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#138808] hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    Capture &amp; Update Face
                  </button>
                  <button
                    type="button"
                    onClick={flipCam}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    Flip
                  </button>
                  <button
                    type="button"
                    onClick={stopCam}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <CameraOff className="w-4 h-4" />
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startCam()}
                  disabled={retakeBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-[#FFD100] text-xs font-bold cursor-pointer"
                >
                  {retakeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  Retake Face via Camera
                </button>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Upload Clear Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadFaceFile(e.target.files?.[0])}
                  />
                </label>
              </div>
            )}

            {retakeErr && <p className="text-xs font-semibold text-rose-700">{retakeErr}</p>}
            {retakeMsg && (
              <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                {retakeMsg}
              </p>
            )}
          </div>

          {/* Linked Household Members */}
          {resident.family_members?.length > 0 && (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-[#111827] text-white px-4 py-2.5 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#FFD100]" />
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Household / Same Door No. Family Members ({resident.family_members.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-200">
                {resident.family_members.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => onSelectFamilyMember?.(m.id)}
                    className="px-4 py-3 flex items-center justify-between text-xs sm:text-sm hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Home className="w-4 h-4 text-slate-400 shrink-0" />
                      <div>
                        <p className="font-bold text-[#111827]">{m.full_name}</p>
                        <p className="text-xs text-slate-500">
                          {m.relation_to_head || 'Member'} &middot; {m.age ?? '—'} yrs &middot; {m.gender || '—'}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-600">
                      {m.epic_id || '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Pencil Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            {/* Sticky Charcoal & Gold Header */}
            <div className="px-5 py-4 bg-[#111827] text-white border-b-2 border-[#FFD100] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm sm:text-base truncate">
                  Edit Citizen Details
                </h3>
                <p className="text-[11px] text-[#FFD100] font-mono truncate">
                  {resident.full_name} &bull; {resident.epic_id || `#${resident.id}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-sm">
                {!isAdmin && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 font-semibold">
                    Volunteer access: You can update Phone Number, Caste, Voter Note, TDP Membership Card, and Aadhaar details here.
                  </div>
                )}

                <div className="rounded-2xl bg-slate-50/90 border border-slate-200/90 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Citizen &amp; Contact Details
                  </div>
              {isAdmin && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
                    <input
                      required
                      value={editForm.full_name}
                      onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Telugu Name</label>
                    <input
                      value={editForm.telugu_name}
                      onChange={(e) => setEditForm({ ...editForm, telugu_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Guardian Name</label>
                    <input
                      value={editForm.guardian_name}
                      onChange={(e) => setEditForm({ ...editForm, guardian_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </>
              )}
              <div className={!isAdmin ? 'sm:col-span-2' : ''}>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  placeholder="Enter 10-digit mobile number"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {isAdmin && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Age</label>
                    <input
                      type="number"
                      value={editForm.age}
                      onChange={(e) => setEditForm({ ...editForm, age: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Gender</label>
                    <select
                      value={editForm.gender}
                      onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Door No.</label>
                    <input
                      value={editForm.door_no}
                      onChange={(e) => setEditForm({ ...editForm, door_no: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Street / Locality</label>
                    <input
                      value={editForm.street_name}
                      onChange={(e) => setEditForm({ ...editForm, street_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">EPIC ID</label>
                    <input
                      value={editForm.epic_id}
                      onChange={(e) => setEditForm({ ...editForm, epic_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Booth</label>
                      <input
                        value={editForm.booth_no}
                        onChange={(e) => setEditForm({ ...editForm, booth_no: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Serial</label>
                      <input
                        value={editForm.serial_no}
                        onChange={(e) => setEditForm({ ...editForm, serial_no: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Caste / కులం</label>
                <input
                  list="ward24-caste-options"
                  value={editForm.caste}
                  onChange={(e) => setEditForm({ ...editForm, caste: e.target.value })}
                  placeholder="e.g. Kapu, BC-B, SC, OC..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <datalist id="ward24-caste-options">
                  <option value="OC" />
                  <option value="BC-A" />
                  <option value="BC-B" />
                  <option value="BC-C" />
                  <option value="BC-D" />
                  <option value="BC-E" />
                  <option value="SC" />
                  <option value="ST" />
                  <option value="Kapu" />
                  <option value="Kamma" />
                  <option value="Reddy" />
                  <option value="Raju" />
                  <option value="Settibalija" />
                  <option value="Yadava" />
                </datalist>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Voter Note / గమనిక</label>
                <textarea
                  rows={2}
                  value={editForm.note}
                  onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}
                  placeholder="Add voter note, feedback, or follow-up details..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5"
                />
              </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/70 border border-[#FFD100] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                    TDP Membership Card / టీడీపీ సభ్యత్వ కార్డు
                  </h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      TDP Membership ID
                    </label>
                    <input
                      value={editForm.tdp_member_id}
                      onChange={(e) => setEditForm({ ...editForm, tdp_member_id: e.target.value })}
                      placeholder="e.g. TDP-W24-00123"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono"
                    />
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>TDP Card Photo</span>
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111827] text-[#FFD100] text-[11px] font-bold cursor-pointer">
                        <Upload className="w-3 h-3" />
                        {tdpCardPreview ? 'Change' : 'Upload'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleAadhaarFile('tdp', e.target.files?.[0])}
                        />
                      </label>
                    </div>
                    {tdpCardPreview ? (
                      <img
                        src={tdpCardPreview}
                        alt="TDP Card"
                        className="w-full h-24 object-cover rounded-lg border border-slate-200"
                      />
                    ) : (
                      <div className="w-full h-16 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-[11px] text-slate-400">
                        No TDP card photo
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <AadhaarUploadFields
                epicOrId={resident.epic_id || `#${resident.id}`}
                aadhaarNumber={aadhaarNumber}
                onAadhaarNumberChange={setAadhaarNumber}
                frontPreview={frontPreview}
                backPreview={backPreview}
                onSelectFile={handleAadhaarFile}
              />
              {editError && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
                  {editError}
                </div>
              )}
              </div>

              {/* Sticky Footer */}
              <div className="px-5 py-3.5 bg-white/95 backdrop-blur border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-6 py-2.5 rounded-xl bg-[#FFD100] hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs sm:text-sm shadow-xs cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value, mono = false }) {
  return (
    <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
      <div className="sm:col-span-5 text-slate-500 font-semibold">{label}</div>
      <div className={`sm:col-span-7 font-bold text-slate-900 ${mono ? 'font-mono' : ''}`}>
        {value}
      </div>
    </div>
  );
}
