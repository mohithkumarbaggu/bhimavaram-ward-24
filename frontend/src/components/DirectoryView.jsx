import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api, assetUrl } from '../api';
import { AadhaarUploadFields, fileToBase64 } from './AadhaarSection';
import VoterCardModal from './VoterCardModal';

const EMPTY_FORM = {
  full_name: '',
  telugu_name: '',
  relation_to_head: 'Self',
  age: '',
  gender: 'Male',
  phone: '',
  aadhaar_last4: '',
  aadhaar_number: '',
  epic_id: '',
  booth_no: '',
  serial_no: '',
  occupation: '',
  caste: '',
  note: '',
  tdp_member_id: '',
  door_no: '',
  street_name: '',
  ward_no: '24',
  welfare_schemes: '',
};

export default function DirectoryView({
  selectedResidentId,
  initialQuery = '',
  isAdmin = true,
  onOpenFullPage,
  onClearSelected,
  onDataChanged,
}) {
  const [residents, setResidents] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState(initialQuery);
  const [gender, setGender] = useState('');
  const [faceFilter, setFaceFilter] = useState('');
  const [phoneFilter, setPhoneFilter] = useState(''); // '' | 'true' | 'false'
  const [detailsFilter, setDetailsFilter] = useState(''); // '' | 'verified' | 'pending'
  const [phoneStats, setPhoneStats] = useState({ withPhone: null, total: null });
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 30;

  function isDetailsVerified(r) {
    return Boolean(
      r?.phone &&
        r?.aadhaar_number &&
        r?.aadhaar_front_url &&
        r?.aadhaar_back_url
    );
  }

  // Modal state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingResident, setEditingResident] = useState(null);
  const [frontPreview, setFrontPreview] = useState('');
  const [backPreview, setBackPreview] = useState('');
  const [frontBase64, setFrontBase64] = useState('');
  const [backBase64, setBackBase64] = useState('');
  const [tdpCardPreview, setTdpCardPreview] = useState('');
  const [tdpCardBase64, setTdpCardBase64] = useState('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Detail / Enroll Modal
  const [detailResident, setDetailResident] = useState(null);
  const [enrollWebcamOpen, setEnrollWebcamOpen] = useState(false);
  const [enrollStatus, setEnrollStatus] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  async function loadPhoneStats() {
    try {
      const s = await api.getStats();
      if (s && typeof s.with_phone === 'number') {
        setPhoneStats({ withPhone: s.with_phone, total: s.total_residents || 0 });
      }
    } catch {
      // ignore stats error
    }
  }

  useEffect(() => {
    loadPhoneStats();
  }, []);

  async function loadResidents(targetPage = page) {
    setLoading(true);
    try {
      const params = { q, gender, limit: PAGE_SIZE, offset: targetPage * PAGE_SIZE };
      if (faceFilter === 'enrolled') params.face_enrolled = true;
      if (faceFilter === 'pending') params.face_enrolled = false;
      if (phoneFilter) params.has_phone = phoneFilter;
      if (detailsFilter) params.verification_status = detailsFilter;
      const res = await api.listResidents(params);
      setResidents(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(0);
    const t = setTimeout(() => loadResidents(0), 200);
    return () => clearTimeout(t);
  }, [q, gender, faceFilter, phoneFilter, detailsFilter]);

  useEffect(() => {
    if (page > 0) loadResidents(page);
  }, [page]);

  useEffect(() => {
    if (selectedResidentId) {
      openDetail(selectedResidentId);
      onClearSelected?.();
    }
  }, [selectedResidentId]);

  async function openDetail(rOrId) {
    const id = typeof rOrId === 'object' ? rOrId.id : rOrId;
    const preloaded = typeof rOrId === 'object' ? rOrId : null;
    if (onOpenFullPage && preloaded) {
      onOpenFullPage(preloaded);
      api.getResident(id).then((full) => {
        if (full) onOpenFullPage(full);
      }).catch(() => {});
      return;
    }
    try {
      const data = await api.getResident(id);
      if (onOpenFullPage) {
        onOpenFullPage(data);
        return;
      }
      setDetailResident(data);
      setEnrollStatus('');
    } catch (err) {
      console.error(err);
    }
  }

  function openCreate() {
    setEditingId(null);
    setEditingResident(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function openEdit(r) {
    setEditingId(r.id);
    setEditingResident(r);
    setFrontPreview(r.aadhaar_front_url ? assetUrl(r.aadhaar_front_url) : '');
    setBackPreview(r.aadhaar_back_url ? assetUrl(r.aadhaar_back_url) : '');
    setFrontBase64('');
    setBackBase64('');
    setTdpCardPreview(r.tdp_card_url ? assetUrl(r.tdp_card_url) : '');
    setTdpCardBase64('');
    setForm({
      full_name: r.full_name || '',
      telugu_name: r.telugu_name || '',
      relation_to_head: r.relation_to_head || 'Self',
      age: r.age ?? '',
      gender: r.gender || 'Male',
      phone: r.phone || '',
      aadhaar_last4: r.aadhaar_last4 || '',
      aadhaar_number: r.aadhaar_number || '',
      epic_id: r.epic_id || '',
      booth_no: r.booth_no || '',
      serial_no: r.serial_no || '',
      occupation: r.occupation || '',
      caste: r.caste || '',
      note: r.note || '',
      tdp_member_id: r.tdp_member_id || '',
      door_no: r.door_no || '',
      street_name: r.street_name || '',
      ward_no: r.ward_no || '24',
      welfare_schemes: (r.welfare_schemes || []).join(', '),
    });
    setShowForm(true);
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

  async function handleSave(e) {
    e.preventDefault();
    const digits = (form.aadhaar_number || '').replace(/\D/g, '');
    if (digits && digits.length !== 12) {
      alert('Please enter a valid 12-digit Aadhaar number.');
      return;
    }
    setSaving(true);
    try {
      const payload = isAdmin
        ? {
            ...form,
            age: form.age === '' ? null : Number(form.age),
            welfare_schemes: form.welfare_schemes
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {
            phone: form.phone,
            aadhaar_number: digits,
            caste: form.caste,
            note: form.note,
            tdp_member_id: form.tdp_member_id,
          };
      if (editingId) {
        if (digits !== (editingResident?.aadhaar_number || '')) {
          payload.aadhaar_number = digits;
        }
        if (frontBase64) payload.front_base64 = frontBase64;
        if (backBase64) payload.back_base64 = backBase64;
        if (tdpCardBase64) payload.tdp_card_base64 = tdpCardBase64;
        if (editingResident?.epic_id && !payload.epic_id) payload.epic_id = editingResident.epic_id;

        const updated = await api.updateResident(editingId, payload);
        setResidents((prev) =>
          prev.map((row) => (row.id === editingId ? { ...row, ...updated } : row))
        );
        setSaveSuccessMsg('Updated successfully!');
        setTimeout(() => setSaveSuccessMsg(''), 5000);
        setShowForm(false);
        onDataChanged?.();
        return;
      } else if (isAdmin) {
        await api.createResident(payload);
        setSaveSuccessMsg('Resident added successfully!');
        setTimeout(() => setSaveSuccessMsg(''), 5000);
      }
      setShowForm(false);
      await loadResidents();
      onDataChanged?.();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id, name) {
    if (!confirm(`Delete resident "${name}"?`)) return;
    try {
      await api.deleteResident(id);
      if (detailResident?.id === id) setDetailResident(null);
      await loadResidents();
      onDataChanged?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleEnrollFile(residentId, file) {
    if (!file) return;
    setEnrollStatus('Enrolling face...');
    try {
      const res = await api.enrollFaceFile(residentId, file);
      setEnrollStatus('Face enrolled successfully!');
      setDetailResident((prev) => ({ ...prev, ...res.resident }));
      await loadResidents();
      onDataChanged?.();
    } catch (err) {
      setEnrollStatus(`Error: ${err.message}`);
    }
  }

  async function startEnrollCam() {
    setEnrollStatus('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      setEnrollWebcamOpen(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 50);
    } catch (err) {
      setEnrollStatus(`Camera error: ${err.message}`);
    }
  }

  function stopEnrollCam() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setEnrollWebcamOpen(false);
  }

  async function captureEnrollCam() {
    if (!videoRef.current || !detailResident) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0);
    const b64 = canvas.toDataURL('image/jpeg', 0.92);
    stopEnrollCam();
    setEnrollStatus('Extracting face embedding...');
    try {
      const res = await api.enrollFaceBase64(detailResident.id, b64);
      setEnrollStatus('Face enrolled successfully!');
      setDetailResident((prev) => ({ ...prev, ...res.resident }));
      await loadResidents();
      onDataChanged?.();
    } catch (err) {
      setEnrollStatus(`Error: ${err.message}`);
    }
  }

  return (
    <div className="space-y-4">
      {saveSuccessMsg && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs sm:text-sm font-bold shadow-xs">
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

      {/* Search & Filters */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-[#16686B] text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider truncate">
              Ward 24 Voters Directory
            </h2>
            <p className="text-[11px] text-teal-100">
              {total} total records
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-xs transition cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Voter
            </button>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#16686B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name, guardian, door no, street, phone, or EPIC ID..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16686B]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#16686B]"
            >
              <option value="">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>

            <select
              value={faceFilter}
              onChange={(e) => setFaceFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#16686B]"
            >
              <option value="">All Face Status</option>
              <option value="enrolled">Face Enrolled</option>
              <option value="pending">Not Enrolled</option>
            </select>

            <select
              value={phoneFilter}
              onChange={(e) => setPhoneFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#16686B]"
            >
              <option value="">All Phone Numbers</option>
              <option value="true">
                With Phone ({phoneStats.withPhone !== null ? phoneStats.withPhone : '—'})
              </option>
              <option value="false">
                No Phone (
                {phoneStats.withPhone !== null && phoneStats.total !== null
                  ? Math.max(0, phoneStats.total - phoneStats.withPhone)
                  : '—'}
                )
              </option>
            </select>
          </div>

          {/* Details Status Filter Pills */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200/80 text-xs font-bold">
            {[
              { id: '', label: 'All Voters' },
              { id: 'verified', label: 'Verified Details' },
              { id: 'pending', label: 'Pending Details' },
            ].map((opt) => (
              <button
                key={opt.id || 'all'}
                type="button"
                onClick={() => setDetailsFilter(opt.id)}
                className={`py-2 px-2 rounded-xl transition cursor-pointer truncate ${
                  detailsFilter === opt.id
                    ? 'bg-[#16686B] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table (Desktop) & Cards (Mobile) */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-2.5 bg-teal-50/60 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>Showing <strong className="text-[#16686B]">{residents.length}</strong> of <strong className="text-slate-900">{total}</strong> Ward 24 voters</span>
          {phoneStats.withPhone !== null && (
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-teal-200 text-[#16686B] font-bold text-[11px]">
              📞 {phoneStats.withPhone} Persons with Phone ({Math.max(0, (phoneStats.total || 0) - phoneStats.withPhone)} No Phone)
            </span>
          )}
        </div>

        {/* Mobile Citizen Cards */}
        <div className="sm:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading residents...</div>
          ) : residents.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No matching residents found.</div>
          ) : (
            residents.map((r) => (
              <div
                key={r.id}
                onClick={() => openDetail(r)}
                className="p-3.5 flex items-center gap-3 active:bg-teal-50/40 cursor-pointer"
              >
                {r.photo_url ? (
                  <img
                    src={assetUrl(r.photo_url)}
                    alt=""
                    loading="lazy"
                    className="w-12 h-12 rounded-2xl object-cover border-2 border-[#16686B]/25 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-[#16686B]/10 flex items-center justify-center text-[#16686B] shrink-0">
                    <User className="w-6 h-6" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-extrabold text-slate-900 text-sm truncate uppercase">{r.full_name}</p>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isDetailsVerified(r)
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {isDetailsVerified(r) ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span className="px-2 py-0.5 rounded-md bg-[#16686B]/10 text-[#16686B] font-mono text-[11px] font-bold">
                      {r.epic_id || `ID-${r.id}`}
                    </span>
                    <span className="text-[11px] text-slate-600 font-medium">
                      Door {r.door_no || '—'} &middot; Booth {r.booth_no || '24/2'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {r.age ? `${r.age} yrs` : '—'} &middot; {r.gender || '—'}
                    {r.serial_no ? ` · Sl ${r.serial_no}` : ''}
                    {r.phone ? ` · ${r.phone}` : ''}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#16686B] text-white text-xs uppercase tracking-wider">
                <th className="py-3 px-4 font-semibold">Resident</th>
                <th className="py-3 px-4 font-semibold">Door No. &amp; Street</th>
                <th className="py-3 px-4 font-semibold">Voter / EPIC</th>
                <th className="py-3 px-4 font-semibold">Phone</th>
                <th className="py-3 px-4 font-semibold">Face ID</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Loading residents...
                  </td>
                </tr>
              ) : residents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No matching residents found.
                  </td>
                </tr>
              ) : (
                residents.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50/80 transition cursor-pointer"
                    onClick={() => openDetail(r)}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {r.photo_url ? (
                          <img
                            src={assetUrl(r.photo_url)}
                            alt=""
                            loading="lazy"
                            className="w-10 h-10 rounded-full object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                            <User className="w-5 h-5" />
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-slate-900">{r.full_name}</div>
                          <div className="text-xs text-slate-500">
                            {r.age ? `${r.age} yrs` : '—'} &middot; {r.gender || '—'}
                            {r.telugu_name ? ` · ${r.telugu_name}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{r.door_no || '—'}</div>
                      <div className="text-xs text-slate-500">{r.street_name || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-medium text-slate-800">
                        {r.epic_id || '—'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {r.booth_no ? `Booth ${r.booth_no}` : ''}
                        {r.serial_no ? ` / Sl ${r.serial_no}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{r.phone || '—'}</td>
                    <td className="py-3 px-4">
                      {r.face_enrolled ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Enrolled
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500">
                          Pending
                        </span>
                      )}
                    </td>
                    <td
                      className="py-3 px-4 text-right space-x-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => openEdit(r)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => handleDelete(r.id, r.full_name)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {total > PAGE_SIZE && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page <strong>{page + 1}</strong> of <strong>{Math.ceil(total / PAGE_SIZE)}</strong> ({total} records)
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => ((p + 1) * PAGE_SIZE < total ? p + 1 : p))}
                disabled={(page + 1) * PAGE_SIZE >= total}
                className="px-3 py-1.5 rounded-lg bg-[#16686B] hover:bg-[#125558] disabled:opacity-40 text-white font-semibold cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-4 bg-[#111827] text-white border-b-2 border-[#FFD100] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm sm:text-base truncate">
                  {editingId ? 'Edit Citizen Details' : 'Add New Resident — Ward 24'}
                </h3>
                {editingResident && (
                  <p className="text-[11px] text-[#FFD100] font-mono truncate">
                    {editingResident.full_name} &bull; {editingResident.epic_id || `#${editingResident.id}`}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                {!isAdmin && (
                  <div className="sm:col-span-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 font-semibold">
                    Volunteer access: You can update Phone Number, Caste, Voter Note, TDP Membership Card, and Aadhaar details here.
                  </div>
                )}
              {isAdmin && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Full Name *</label>
                    <input
                      required
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Telugu Name</label>
                    <input
                      value={form.telugu_name}
                      onChange={(e) => setForm({ ...form, telugu_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Door No.</label>
                    <input
                      value={form.door_no}
                      onChange={(e) => setForm({ ...form, door_no: e.target.value })}
                      placeholder="e.g. 24-1-102"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Street / Locality</label>
                    <input
                      value={form.street_name}
                      onChange={(e) => setForm({ ...form, street_name: e.target.value })}
                      placeholder="e.g. Juvvalapalem Road"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Age</label>
                    <input
                      type="number"
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Gender</label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Phone</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {isAdmin && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Relation to Head</label>
                    <input
                      value={form.relation_to_head}
                      onChange={(e) => setForm({ ...form, relation_to_head: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Voter EPIC ID</label>
                    <input
                      value={form.epic_id}
                      onChange={(e) => setForm({ ...form, epic_id: e.target.value })}
                      placeholder="e.g. AP241420108"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Booth No.</label>
                      <input
                        value={form.booth_no}
                        onChange={(e) => setForm({ ...form, booth_no: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Serial No.</label>
                      <input
                        value={form.serial_no}
                        onChange={(e) => setForm({ ...form, serial_no: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Occupation</label>
                    <input
                      value={form.occupation}
                      onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Caste / కులం</label>
                <input
                  list="ward24-dir-caste-options"
                  value={form.caste}
                  onChange={(e) => setForm({ ...form, caste: e.target.value })}
                  placeholder="e.g. Kapu, BC-B, SC, OC..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <datalist id="ward24-dir-caste-options">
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
                <label className="block text-xs font-medium text-slate-600 mb-1">Voter Note / గమనిక</label>
                <textarea
                  rows={2}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="Add voter note, feedback, or follow-up details..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2 p-3.5 rounded-xl bg-amber-50/70 border border-[#FFD100] space-y-2.5">
                <h4 className="text-xs font-bold text-slate-900">
                  TDP Membership Card / టీడీపీ సభ్యత్వ కార్డు
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      TDP Membership ID
                    </label>
                    <input
                      value={form.tdp_member_id}
                      onChange={(e) => setForm({ ...form, tdp_member_id: e.target.value })}
                      placeholder="e.g. TDP-W24-00123"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono"
                    />
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>TDP Card Photo</span>
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111827] text-[#FFD100] text-[11px] font-bold cursor-pointer">
                        Upload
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
                        className="w-full h-20 object-cover rounded-lg border border-slate-200"
                      />
                    ) : (
                      <div className="w-full h-14 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-[11px] text-slate-400">
                        No TDP card photo
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {editingId && editingResident ? (
                <div className="sm:col-span-2">
                  <AadhaarUploadFields
                    epicOrId={editingResident.epic_id || `#${editingResident.id}`}
                    aadhaarNumber={form.aadhaar_number}
                    onAadhaarNumberChange={(val) => setForm({ ...form, aadhaar_number: val })}
                    frontPreview={frontPreview}
                    backPreview={backPreview}
                    onSelectFile={handleAadhaarFile}
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Full Aadhaar Number (12 Digits)</label>
                  <input
                    maxLength={12}
                    inputMode="numeric"
                    value={form.aadhaar_number}
                    onChange={(e) => setForm({ ...form, aadhaar_number: e.target.value.replace(/\D/g, '') })}
                    placeholder="12-digit Aadhaar"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              )}
              {isAdmin && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Welfare Schemes (comma separated)
                  </label>
                  <input
                    value={form.welfare_schemes}
                    onChange={(e) => setForm({ ...form, welfare_schemes: e.target.value })}
                    placeholder="e.g. NTR Bharosa Pension, Deepam-2, Arogyasri"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              )}
              </div>
              <div className="px-5 py-3.5 bg-white/95 backdrop-blur border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-[#FFD100] hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs sm:text-sm shadow-xs cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Resident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail + e-EPIC Digital Voter Card Modal */}
      {detailResident && (
        <VoterCardModal
          resident={detailResident}
          onClose={() => {
            stopEnrollCam();
            setDetailResident(null);
          }}
          onEdit={(r) => {
            stopEnrollCam();
            setDetailResident(null);
            openEdit(r);
          }}
          onEnrollFile={handleEnrollFile}
          onStartCam={startEnrollCam}
          enrollWebcamOpen={enrollWebcamOpen}
          videoRef={videoRef}
          onCaptureCam={captureEnrollCam}
          onStopCam={stopEnrollCam}
          enrollStatus={enrollStatus}
          onResidentUpdated={(updated) => {
            setDetailResident((prev) => ({ ...prev, ...updated }));
            loadResidents();
          }}
        />
      )}
    </div>
  );
}

