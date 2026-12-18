import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bus,
  Calendar,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Filter,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Printer,
  RefreshCw,
  Star,
  Stethoscope,
  SwitchCamera,
  ThumbsDown,
  ThumbsUp,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { api, assetUrl } from '../api';
import { AadhaarUploadFields, fileToBase64 } from './AadhaarSection';
import { extractFaceEmbeddingFromBase64 } from '../faceBrowserEngine';
import { MEDICAL_QUESTIONS, formatCampDate, parseHealthRecord } from '../utils/healthCamp';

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

  const [activeSubTab, setActiveSubTab] = useState('details'); // 'details' | 'documents' | 'household' | 'notes'
  const [lightbox, setLightbox] = useState(null); // { src, title }

  // Send SMS Sheet State
  const [showSmsSheet, setShowSmsSheet] = useState(false);
  const [smsPhone, setSmsPhone] = useState(resident.phone || '');
  const [smsBody, setSmsBody] = useState('');

  // Quick Note Tab State
  const [quickNote, setQuickNote] = useState(resident.note || '');
  const [savingNote, setSavingNote] = useState(false);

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
    setSmsPhone(resident.phone || '');
    setQuickNote(resident.note || '');
    setSmsBody(
      `🙏 ప్రియమైన ${resident.full_name} గారికి నమస్కారం!\n\n` +
        `🗳️ ఓటరు ఐడి: ${resident.epic_id || `ID-${resident.id}`}\n` +
        `🏛️ వార్డు: ${resident.ward_no || '24'} | బూత్: ${resident.booth_no || '24/2'} | క్రమసంఖ్య: ${resident.serial_no || '—'}\n` +
        `📍 పోలింగ్ కేంద్రం: ${resident.polling_station || 'Bhimavaram Ward 24 Polling Station'}\n\n` +
        `— మన 24వ వార్డు, భీమవరం`
    );
  }, [resident.id, resident.full_name, resident.phone]);

  useEffect(() => {
    return () => stopCam();
  }, []);

  async function updateVoterFlags(patch) {
    const prevSnapshot = {};
    for (const k of Object.keys(patch)) {
      prevSnapshot[k] = resident[k];
    }
    // Optimistic instant UI update
    onResidentUpdated?.(patch);
    try {
      const updated = await api.updateResident(resident.id, patch);
      onResidentUpdated?.(updated);
    } catch (err) {
      onResidentUpdated?.(prevSnapshot);
      alert(err.message);
    }
  }

  async function handleSaveQuickNote(e) {
    e.preventDefault();
    setSavingNote(true);
    try {
      const updated = await api.updateResident(resident.id, { note: quickNote });
      onResidentUpdated?.(updated);
      setSaveSuccessMsg('Note updated successfully!');
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingNote(false);
    }
  }

  function openWhatsApp() {
    const digits = String(resident.phone || '').replace(/\D/g, '');
    const target = digits.length === 10 ? `91${digits}` : digits;
    const encoded = encodeURIComponent(smsBody);
    const url = target ? `https://wa.me/${target}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function openMap() {
    const q = encodeURIComponent(
      `${resident.door_no || ''} ${resident.street_name || ''} Bhimavaram Ward 24 Andhra Pradesh 534202`.trim()
    );
    window.open(`https://www.google.com/maps/search/?api=1&query=${q}`, '_blank', 'noopener,noreferrer');
  }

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
      } catch {}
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
      } catch {}
      const res = await api.enrollFaceBase64(resident.id, b64, emb);
      setRetakeMsg('Face photo updated successfully!');
      if (res.resident) onResidentUpdated?.(res.resident);
    } catch (err) {
      setRetakeErr(err.message || 'Failed to update face photo.');
    } finally {
      setRetakeBusy(false);
    }
  }

  const relationText = resident.guardian_name || resident.relation_to_head || '—';
  const relationPrefix = resident.relation_to_head?.startsWith('Husband')
    ? 'Husband'
    : resident.relation_to_head?.startsWith('Mother')
    ? 'Mother'
    : 'Son / Guardian';

  return (
    <div className="max-w-2xl mx-auto space-y-3.5 pb-6">
      {/* Top Header Row: Left Back + Name, Right Icon-Only Edit & QR */}
      <div className="flex items-center justify-between gap-2 px-1 print:hidden">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 min-w-0 text-slate-900 hover:text-slate-700 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 shrink-0" />
          <span className="font-extrabold text-sm sm:text-base uppercase truncate">
            {resident.full_name}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={openEditModal}
            className="p-2 rounded-xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 shadow-xs cursor-pointer transition"
            title="Edit Details"
            aria-label="Edit Details"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <a
            href={assetUrl(`/api/residents/${resident.id}/qr`)}
            download={`ward24_qr_${resident.epic_id || resident.id}.png`}
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 shadow-xs transition"
            title="Save QR"
            aria-label="Save QR"
          >
            <Download className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* 4-Tab Bar: Details | Documents | Household | Notes */}
      <div className="grid grid-cols-4 border-b border-slate-200 text-xs sm:text-sm font-bold print:hidden">
        {[
          { id: 'details', label: 'Details' },
          { id: 'documents', label: 'Documents' },
          { id: 'household', label: 'Household' },
          { id: 'notes', label: 'Notes' },
        ].map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`py-2.5 text-center border-b-2 transition cursor-pointer ${
                active
                  ? 'border-[#FFD100] text-amber-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {saveSuccessMsg && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs sm:text-sm font-bold shadow-xs print:hidden">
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

      {/* DETAILS TAB */}
      {activeSubTab === 'details' && (
        <div className="space-y-4">
          {/* Teal Hero Profile Card */}
          <div className="bg-[#16686B] text-white rounded-3xl p-5 shadow-md space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {resident.photo_url ? (
                  <img
                    src={assetUrl(resident.photo_url)}
                    alt={resident.full_name}
                    onClick={() =>
                      setLightbox({
                        src: assetUrl(resident.photo_url),
                        title: `${resident.full_name} — Profile Photo`,
                      })
                    }
                    className="w-12 h-12 rounded-2xl object-cover border-2 border-white/40 shrink-0 bg-white/10 cursor-pointer hover:opacity-90"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                    <User className="w-6 h-6 text-white" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold tracking-wide uppercase truncate">
                    {resident.full_name}
                  </h2>
                  <p className="text-xs text-teal-100 truncate">
                    {relationPrefix}: {relationText}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => updateVoterFlags({ is_starred: !resident.is_starred })}
                className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer shrink-0"
                title="Star Voter"
              >
                <Star
                  className={`w-5 h-5 ${
                    resident.is_starred ? 'fill-[#FFD100] text-[#FFD100]' : 'text-white/80'
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-white">
                <User className="w-3.5 h-3.5" />
                {resident.age ? `${resident.age} yrs` : '—'} &middot; {resident.gender || '—'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-white">
                <Home className="w-3.5 h-3.5" />
                Ward {resident.ward_no || '24'}
              </span>
              {confidence !== null && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-400/25 text-emerald-100">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {confidence}% {method}
                </span>
              )}
            </div>

            {/* 4 Circular White Action Buttons: Call, SMS, WhatsApp, Print */}
            <div className="grid grid-cols-4 gap-2 pt-1 text-center print:hidden">
              <a
                href={resident.phone ? `tel:${resident.phone}` : undefined}
                onClick={(e) => {
                  if (!resident.phone) {
                    e.preventDefault();
                    openEditModal();
                  }
                }}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-12 h-12 rounded-full bg-white text-[#16686B] flex items-center justify-center shadow-sm group-hover:scale-105 transition">
                  <Phone className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold text-white">Call</span>
              </a>

              <button
                type="button"
                onClick={() => setShowSmsSheet(true)}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-12 h-12 rounded-full bg-white text-[#16686B] flex items-center justify-center shadow-sm group-hover:scale-105 transition">
                  <MessageSquare className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold text-white">SMS</span>
              </button>

              <button
                type="button"
                onClick={openWhatsApp}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-12 h-12 rounded-full bg-white text-[#16686B] flex items-center justify-center shadow-sm group-hover:scale-105 transition">
                  <MessageCircle className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold text-white">WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-12 h-12 rounded-full bg-white text-[#16686B] flex items-center justify-center shadow-sm group-hover:scale-105 transition">
                  <Printer className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold text-white">Print</span>
              </button>
            </div>
          </div>

          {/* IDENTITY & CONTACT CARD */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-[#16686B] text-white px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider">
              Identity &amp; Contact
            </div>

            <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 text-center py-3 bg-slate-50/50">
              <div>
                <p className="text-[11px] text-slate-500 font-semibold">Ward no</p>
                <p className="text-base font-extrabold text-slate-900 mt-0.5">{resident.ward_no || '24'}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 font-semibold">Serial no.</p>
                <p className="text-base font-extrabold text-slate-900 mt-0.5">{resident.serial_no || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 font-semibold">Booth no</p>
                <p className="text-base font-extrabold text-slate-900 mt-0.5">{resident.booth_no || '—'}</p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 text-xs sm:text-sm">
              <DetailRow label="Name & Surname" value={resident.full_name || '—'} />
              <DetailRow label="తెలుగు పేరు / Telugu Name" value={resident.telugu_name || '—'} />
              <DetailRow
                label="Father / Husband / Wife / Guardian"
                value={
                  resident.guardian_name
                    ? `${relationPrefix}: ${resident.guardian_name}`
                    : resident.relation_to_head || '—'
                }
              />
              <DetailRow
                label="Age & Gender"
                value={`${resident.age ?? '—'} yrs · ${resident.gender || '—'}`}
              />
              <DetailRow label="Voter ID (EPIC)" value={resident.epic_id || '—'} mono />
              <DetailRow label="Mobile" value={resident.phone || '—'} mono />
              <DetailRow
                label="Door No. & Address"
                value={`${resident.door_no || '—'}${resident.street_name ? `, ${resident.street_name}` : ''}, Bhimavaram`}
              />
              <DetailRow label="Assembly Constituency" value="59 - Bhimavaram" />
              <DetailRow
                label="Booth address"
                value={resident.polling_station || 'Bhimavaram Ward 24 Polling Station'}
              />
              <DetailRow label="Caste / కులం" value={resident.caste || '—'} />
              {resident.occupation && <DetailRow label="Occupation" value={resident.occupation} />}
              <DetailRow
                label="Aadhaar No."
                value={resident.aadhaar_number || (resident.aadhaar_last4 ? `XXXX-XXXX-${resident.aadhaar_last4}` : '—')}
                mono
              />
              <DetailRow label="TDP Membership ID" value={resident.tdp_member_id || '—'} mono />
              {resident.household?.ration_card_no && (
                <DetailRow
                  label="Ration Card"
                  value={`${resident.household.ration_card_type || 'Card'} · ${resident.household.ration_card_no}`}
                />
              )}
              {resident.welfare_schemes?.length > 0 && (
                <DetailRow label="Welfare Schemes" value={resident.welfare_schemes.join(', ')} />
              )}
              <DetailRow label="Voter Note" value={resident.note || '—'} />
            </div>
          </div>

          {/* 2x3 Quick Action Grid */}
          <div className="grid grid-cols-2 gap-2.5 text-xs sm:text-sm font-bold print:hidden">
            <button
              type="button"
              onClick={openEditModal}
              className="bg-white rounded-2xl border border-slate-200 hover:border-[#FFD100] p-3.5 flex items-center gap-3 text-slate-800 cursor-pointer shadow-xs text-left"
            >
              <Filter className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Edit / Update Details</span>
            </button>

            <button
              type="button"
              onClick={openMap}
              className="bg-white rounded-2xl border border-slate-200 hover:border-[#FFD100] p-3.5 flex items-center gap-3 text-slate-800 cursor-pointer shadow-xs text-left"
            >
              <MapPin className="w-4 h-4 text-amber-500 shrink-0" />
              <span>View on map</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('notes')}
              className="bg-white rounded-2xl border border-slate-200 hover:border-[#FFD100] p-3.5 flex items-center gap-3 text-slate-800 cursor-pointer shadow-xs text-left"
            >
              <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Add note</span>
            </button>

            <button
              type="button"
              onClick={() => updateVoterFlags({ is_done: !resident.is_done })}
              className={`rounded-2xl border p-3.5 flex items-center gap-3 cursor-pointer shadow-xs text-left transition ${
                resident.is_done
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-emerald-300'
              }`}
            >
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${resident.is_done ? 'text-emerald-600' : 'text-emerald-500'}`} />
              <span>{resident.is_done ? 'Done ✓' : 'Mark as done'}</span>
            </button>

            <button
              type="button"
              onClick={() => updateVoterFlags({ transport_required: !resident.transport_required })}
              className={`rounded-2xl border p-3.5 flex items-center gap-3 cursor-pointer shadow-xs text-left transition ${
                resident.transport_required
                  ? 'bg-amber-50 border-[#FFD100] text-amber-900'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-amber-300'
              }`}
            >
              <Bus className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{resident.transport_required ? 'Transport Needed ✓' : 'Transport required'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('household')}
              className="bg-white rounded-2xl border border-slate-200 hover:border-[#FFD100] p-3.5 flex items-center gap-3 text-slate-800 cursor-pointer shadow-xs text-left"
            >
              <Users className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Select for family</span>
            </button>
          </div>

          {/* Preference & Delivery Status */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 space-y-3 print:hidden">
            <p className="text-xs font-bold text-slate-500">Preference</p>
            <div className="grid grid-cols-3 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => updateVoterFlags({ preference: resident.preference === 'favour' ? '' : 'favour' })}
                className={`py-2.5 px-2 rounded-2xl border flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  resident.preference === 'favour'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5 text-amber-500" />
                Favour
              </button>
              <button
                type="button"
                onClick={() => updateVoterFlags({ preference: resident.preference === 'other' ? '' : 'other' })}
                className={`py-2.5 px-2 rounded-2xl border flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  resident.preference === 'other'
                    ? 'bg-rose-50 border-rose-400 text-rose-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5 text-amber-500" />
                Favour to others
              </button>
              <button
                type="button"
                onClick={() => updateVoterFlags({ preference: resident.preference === 'neutral' ? '' : 'neutral' })}
                className={`py-2.5 px-2 rounded-2xl border flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  resident.preference === 'neutral'
                    ? 'bg-amber-50 border-[#FFD100] text-amber-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                Neutral
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => updateVoterFlags({ pamphlet_given: !resident.pamphlet_given })}
                className={`py-2.5 px-3 rounded-2xl border flex items-center gap-2 cursor-pointer transition ${
                  resident.pamphlet_given
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center text-[11px] font-extrabold">
                  P
                </span>
                <span>Pamphlet given</span>
              </button>

              <button
                type="button"
                onClick={() => updateVoterFlags({ letter_delivered: !resident.letter_delivered })}
                className={`py-2.5 px-3 rounded-2xl border flex items-center gap-2 cursor-pointer transition ${
                  resident.letter_delivered
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center text-[11px] font-extrabold">
                  L
                </span>
                <span>Letter delivered</span>
              </button>
            </div>
          </div>

          {/* Saved Document Photos (Aadhaar + TDP Card) */}
          {(resident.aadhaar_front_url || resident.aadhaar_back_url || resident.tdp_card_url) && (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Uploaded Documents
              </h4>
              <div className="flex flex-wrap gap-3">
                {resident.aadhaar_front_url && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({ src: assetUrl(resident.aadhaar_front_url), title: 'Aadhaar Front' })
                    }
                    className="block text-left cursor-pointer"
                  >
                    <img
                      src={assetUrl(resident.aadhaar_front_url)}
                      alt="Aadhaar Front"
                      className="w-36 h-24 object-cover rounded-xl border border-slate-300"
                    />
                    <span className="text-[10px] text-slate-500 block mt-0.5">Aadhaar Front</span>
                  </button>
                )}
                {resident.aadhaar_back_url && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({ src: assetUrl(resident.aadhaar_back_url), title: 'Aadhaar Back' })
                    }
                    className="block text-left cursor-pointer"
                  >
                    <img
                      src={assetUrl(resident.aadhaar_back_url)}
                      alt="Aadhaar Back"
                      className="w-36 h-24 object-cover rounded-xl border border-slate-300"
                    />
                    <span className="text-[10px] text-slate-500 block mt-0.5">Aadhaar Back</span>
                  </button>
                )}
                {resident.tdp_card_url && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({ src: assetUrl(resident.tdp_card_url), title: 'TDP Membership Card' })
                    }
                    className="block text-left cursor-pointer"
                  >
                    <img
                      src={assetUrl(resident.tdp_card_url)}
                      alt="TDP Card"
                      className="w-36 h-24 object-cover rounded-xl border-2 border-[#FFD100]"
                    />
                    <span className="text-[10px] text-slate-700 font-semibold block mt-0.5">TDP Membership Card</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Previous Medical Camp History */}
          {Array.isArray(resident.health_history) && resident.health_history.length > 0 && (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-[#16686B] px-5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-[#FFD100]" />
                  Medical Camp History
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[#FFD100] text-[10px] font-bold">
                  {resident.health_history.length} {resident.health_history.length === 1 ? 'Visit' : 'Visits'}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {resident.health_history.map((h) => {
                  const hp = parseHealthRecord(h);
                  const checkedQs = MEDICAL_QUESTIONS.filter((q) => hp.questions?.[q.key]);
                  return (
                    <div key={h.id} className="p-4 sm:px-5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#16686B] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          Medical Camp Date: {formatCampDate(hp.campDate)}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            h.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {h.status === 'completed' ? 'Checked ✓' : 'Pending'}
                        </span>
                      </div>
                      {checkedQs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {checkedQs.map((q) => (
                            <span
                              key={q.key}
                              className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[10px] font-semibold text-[#16686B]"
                            >
                              ✓ {q.label}
                            </span>
                          ))}
                        </div>
                      )}
                      {hp.problems && (
                        <p className="text-rose-700 font-semibold">
                          Problem: {hp.problems}
                        </p>
                      )}
                      {h.prescription && (
                        <p className="text-sky-800 font-semibold">
                          Prescription (Rx): {h.prescription}
                        </p>
                      )}
                      {hp.prescriptionUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightbox({
                              src: assetUrl(hp.prescriptionUrl),
                              title: `Prescription (${formatCampDate(hp.campDate)})`,
                            })
                          }
                          className="block text-left cursor-pointer"
                        >
                          <img
                            src={assetUrl(hp.prescriptionUrl)}
                            alt="Medical Camp Prescription"
                            className="w-28 h-20 object-cover rounded-xl border border-slate-200"
                          />
                          <span className="text-[10px] text-[#16686B] font-semibold block mt-0.5">
                            Tap to view Prescription Photo
                          </span>
                        </button>
                      )}
                      {h.actor_name && (
                        <p className="text-[10px] text-slate-400">
                          Recorded by {h.actor_name}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Face Retake / Photo Update Section */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-slate-700" />
                  Face Retake &amp; Photo Update
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Retake a clear photo to update this voter&rsquo;s profile.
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
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <CameraOff className="w-4 h-4" />
                    Stop
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startCam()}
                  disabled={retakeBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] hover:bg-black text-[#FFD100] text-xs font-bold cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Retake Face Photo
                </button>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Upload New Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadFaceFile(e.target.files?.[0])}
                  />
                </label>
              </div>
            )}

            {retakeBusy && (
              <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Updating voter photo...
              </p>
            )}
            {retakeMsg && (
              <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {retakeMsg}
              </p>
            )}
            {retakeErr && <p className="text-xs font-semibold text-rose-700">{retakeErr}</p>}
          </div>
        </div>
      )}

      {/* DOCUMENTS TAB */}
      {activeSubTab === 'documents' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-[#16686B] text-white px-5 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider">
                  Citizen Documents &amp; Cards
                </h3>
              </div>
              <button
                type="button"
                onClick={openEditModal}
                className="px-3 py-1 rounded-lg bg-[#FFD100] hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer"
              >
                Update Documents
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-5">
              {/* Aadhaar Card Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Aadhaar Card
                  </h4>
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {resident.aadhaar_number || (resident.aadhaar_last4 ? `XXXX-XXXX-${resident.aadhaar_last4}` : 'Not added')}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {resident.aadhaar_front_url ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({ src: assetUrl(resident.aadhaar_front_url), title: 'Aadhaar Front' })
                      }
                      className="block text-left cursor-pointer"
                    >
                      <img
                        src={assetUrl(resident.aadhaar_front_url)}
                        alt="Aadhaar Front"
                        className="w-full h-32 object-cover rounded-2xl border border-slate-200"
                      />
                      <span className="text-[11px] text-slate-600 font-semibold block mt-1">Aadhaar Front</span>
                    </button>
                  ) : (
                    <div className="h-32 rounded-2xl bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                      No Front Photo
                    </div>
                  )}
                  {resident.aadhaar_back_url ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({ src: assetUrl(resident.aadhaar_back_url), title: 'Aadhaar Back' })
                      }
                      className="block text-left cursor-pointer"
                    >
                      <img
                        src={assetUrl(resident.aadhaar_back_url)}
                        alt="Aadhaar Back"
                        className="w-full h-32 object-cover rounded-2xl border border-slate-200"
                      />
                      <span className="text-[11px] text-slate-600 font-semibold block mt-1">Aadhaar Back</span>
                    </button>
                  ) : (
                    <div className="h-32 rounded-2xl bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                      No Back Photo
                    </div>
                  )}
                </div>
              </div>

              {/* TDP Membership Card Section */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    TDP Membership Card
                  </h4>
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {resident.tdp_member_id || 'Not added'}
                  </span>
                </div>
                {resident.tdp_card_url ? (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({ src: assetUrl(resident.tdp_card_url), title: 'TDP Membership Card' })
                    }
                    className="block max-w-xs cursor-pointer"
                  >
                    <img
                      src={assetUrl(resident.tdp_card_url)}
                      alt="TDP Membership Card"
                      className="w-full h-36 object-cover rounded-2xl border-2 border-[#FFD100]"
                    />
                  </button>
                ) : (
                  <div className="h-24 rounded-2xl bg-amber-50/50 border border-dashed border-amber-300 flex items-center justify-center text-xs text-amber-800">
                    No TDP Membership Card photo uploaded
                  </div>
                )}
              </div>

              {/* Voter QR Code */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Digital Voter QR
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {resident.epic_id || `ID-${resident.id}`}
                  </p>
                  <a
                    href={assetUrl(`/api/residents/${resident.id}/qr`)}
                    download={`ward24_qr_${resident.epic_id || resident.id}.png`}
                    className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-xl bg-[#16686B] text-white text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download QR
                  </a>
                </div>
                <img
                  src={assetUrl(`/api/residents/${resident.id}/qr`)}
                  alt="Voter QR"
                  className="w-24 h-24 rounded-xl border border-slate-200 p-1 bg-white shrink-0"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* HOUSEHOLD TAB */}
      {activeSubTab === 'household' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-[#16686B] text-white px-5 py-3 flex items-center gap-2">
            <Users className="w-4 h-4" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider">
              Household / Family Members ({resident.family_members?.length || 0})
            </h3>
          </div>
          {!resident.family_members || resident.family_members.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No other family members linked to Door No. {resident.door_no || '—'}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {resident.family_members.map((m) => (
                <div
                  key={m.id}
                  onClick={() => {
                    setActiveSubTab('details');
                    onSelectFamilyMember?.(m.id);
                  }}
                  className="px-4 py-3.5 flex items-center justify-between text-xs sm:text-sm hover:bg-slate-50 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Home className="w-4 h-4 text-[#16686B] shrink-0" />
                    <div>
                      <p className="font-bold text-slate-900">{m.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {m.relation_to_head || 'Member'} &middot; {m.age ?? '—'} yrs &middot; {m.gender || '—'}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-700">
                    {m.epic_id || '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* NOTES TAB */}
      {activeSubTab === 'notes' && (
        <form onSubmit={handleSaveQuickNote} className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
          <h3 className="font-extrabold text-slate-900 text-sm">Voter Note / గమనిక</h3>
          <textarea
            rows={4}
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            placeholder="Write voter note, feedback, or follow-up details..."
            className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
          />
          <button
            type="submit"
            disabled={savingNote}
            className="w-full py-2.5 rounded-2xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 font-extrabold text-sm cursor-pointer"
          >
            {savingNote ? 'Saving...' : 'Save Note'}
          </button>
        </form>
      )}

      {/* Send SMS Bottom Sheet */}
      {showSmsSheet && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden"
          onClick={() => setShowSmsSheet(false)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Send SMS</h3>
                <p className="text-xs text-slate-500 uppercase font-semibold">{resident.full_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSmsSheet(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Mobile number
              </label>
              <input
                type="tel"
                value={smsPhone}
                onChange={(e) => setSmsPhone(e.target.value)}
                placeholder="Enter 10-digit mobile number"
                className="w-full rounded-2xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                SMS message
              </label>
              <textarea
                rows={6}
                maxLength={600}
                value={smsBody}
                onChange={(e) => setSmsBody(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-sm"
              />
              <p className="text-right text-[11px] text-slate-400 mt-1">{smsBody.length}/600</p>
            </div>

            <a
              href={`sms:${String(smsPhone || '').replace(/\D/g, '')}?body=${encodeURIComponent(smsBody)}`}
              className="w-full py-3 rounded-2xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-xs transition"
            >
              <MessageSquare className="w-4 h-4" />
              Open SMS
            </a>
          </div>
        </div>
      )}

      {/* Pencil Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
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
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Telugu Name</label>
                        <input
                          value={editForm.telugu_name}
                          onChange={(e) => setEditForm({ ...editForm, telugu_name: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Guardian Name</label>
                        <input
                          value={editForm.guardian_name}
                          onChange={(e) => setEditForm({ ...editForm, guardian_name: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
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
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Gender</label>
                        <select
                          value={editForm.gender}
                          onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 bg-white"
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
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Street / Locality</label>
                        <input
                          value={editForm.street_name}
                          onChange={(e) => setEditForm({ ...editForm, street_name: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">EPIC ID</label>
                        <input
                          value={editForm.epic_id}
                          onChange={(e) => setEditForm({ ...editForm, epic_id: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">Booth</label>
                          <input
                            value={editForm.booth_no}
                            onChange={(e) => setEditForm({ ...editForm, booth_no: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">Serial</label>
                          <input
                            value={editForm.serial_no}
                            onChange={(e) => setEditForm({ ...editForm, serial_no: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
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
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                    TDP Membership Card / టీడీపీ సభ్యత్వ కార్డు
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        TDP Membership ID
                      </label>
                      <input
                        value={editForm.tdp_member_id}
                        onChange={(e) => setEditForm({ ...editForm, tdp_member_id: e.target.value })}
                        placeholder="e.g. TDP-W24-00123"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono"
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
      {/* Full-Screen Photo Lightbox with Back Button */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 flex flex-col print:hidden"
          onClick={() => setLightbox(null)}
        >
          <div
            className="px-4 py-3.5 flex items-center justify-between gap-3 bg-black/80 border-b border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <span className="text-xs sm:text-sm font-bold text-white truncate">
              {lightbox.title}
            </span>
            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
            <img
              src={lightbox.src}
              alt={lightbox.title}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value, mono = false }) {
  return (
    <div className="px-5 py-2.5 grid grid-cols-12 gap-2 items-center">
      <div className="col-span-5 text-slate-500 font-medium">{label}</div>
      <div className={`col-span-7 font-bold text-slate-900 break-words ${mono ? 'font-mono' : ''}`}>
        {value}
      </div>
    </div>
  );
}
