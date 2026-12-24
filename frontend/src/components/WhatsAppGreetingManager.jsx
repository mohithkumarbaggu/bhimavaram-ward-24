import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  History,
  ImagePlus,
  Info,
  MessageCircle,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Square,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import { fileToBase64 } from './AadhaarSection';

const GREETING_TEMPLATES = [
  {
    id: 'general',
    label: 'Warm Wishes',
    text: 'నమస్కారం {name} గారు! 🙏\nభీమవరం 24వ వార్డు తరపున మీకు మరియు మీ కుటుంబ సభ్యులకు శుభాకాంక్షలు!\nఎల్లప్పుడూ మీ సేవలో — Bhimavaram Ward 24.',
  },
  {
    id: 'festival',
    label: 'Festival Wishes',
    text: 'ప్రియమైన {name} గారికి పండుగ శుభాకాంక్షలు! 🎉✨\nమీ ఇంట సుఖసంతోషాలు, ఆయురారోగ్యాలు వెల్లివిరియాలని మనస్ఫూర్తిగా కోరుకుంటున్నాము.\n— Bhimavaram Ward 24',
  },
  {
    id: 'health',
    label: 'Health Camp Invite',
    text: 'నమస్కారం {name} గారు! 🏥\nభీమవరం 24వ వార్డు సచివాలయం వద్ద ఉచిత వైద్య శిబిరం నిర్వహించబడుతోంది. దయచేసి మీ ఆధార్ / ఓటర్ ఐడీతో హాజరై ఉచిత ఆరోగ్య పరీక్షలు & మందులు పొందండి.',
  },
  {
    id: 'english',
    label: 'English Greeting',
    text: 'Dear {name},\nWarm greetings from Bhimavaram Ward 24! Wishing you and your family good health, happiness, and prosperity.\nAlways at your service.',
  },
];

const PAGE_SIZE = 50;

export default function WhatsAppGreetingManager({ initialMessage = '' }) {
  const [contacts, setContacts] = useState([]);
  const [consentLogs, setConsentLogs] = useState([]);
  const [duplicatesRemoved, setDuplicatesRemoved] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [query, setQuery] = useState('');
  const [consentFilter, setConsentFilter] = useState('all'); // 'all' | 'opted_in' | 'opted_out'
  const [boothFilter, setBoothFilter] = useState('all');
  const [page, setPage] = useState(0);

  const [messageText, setMessageText] = useState(initialMessage || GREETING_TEMPLATES[0].text);

  useEffect(() => {
    if (initialMessage) {
      setMessageText(initialMessage);
    }
  }, [initialMessage]);
  const [previewMemberId, setPreviewMemberId] = useState('');
  const [savingConsentId, setSavingConsentId] = useState(null);
  const [showConsentLogs, setShowConsentLogs] = useState(false);
  const [copiedType, setCopiedType] = useState('');

  // Image Attachment State
  const [attachedFile, setAttachedFile] = useState(null);
  const [attachedPreview, setAttachedPreview] = useState('');
  const [attachedImageUrl, setAttachedImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [includeImageLink, setIncludeImageLink] = useState(true);

  // Member Selection & Sequential Messaging Queue
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [queuePaused, setQueuePaused] = useState(false);

  async function loadContacts() {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.getWhatsAppContacts();
      setContacts(res.items || []);
      setDuplicatesRemoved(res.duplicates_removed || 0);
      setConsentLogs(res.consent_logs || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load WhatsApp contacts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadContacts();
  }, []);

  const booths = useMemo(() => {
    const set = new Set(contacts.map((c) => c.booth_no).filter(Boolean));
    return Array.from(set).sort();
  }, [contacts]);

  const optedInContacts = useMemo(() => contacts.filter((c) => c.opted_in), [contacts]);
  const optedOutCount = contacts.length - optedInContacts.length;

  const filteredContacts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter((c) => {
      if (consentFilter === 'opted_in' && !c.opted_in) return false;
      if (consentFilter === 'opted_out' && c.opted_in) return false;
      if (boothFilter !== 'all' && c.booth_no !== boothFilter) return false;
      if (!q) return true;
      return (
        c.full_name.toLowerCase().includes(q) ||
        c.telugu_name.toLowerCase().includes(q) ||
        c.phone_10.includes(q) ||
        c.phone_e164.includes(q) ||
        c.epic_id.toLowerCase().includes(q) ||
        c.door_no.toLowerCase().includes(q)
      );
    });
  }, [contacts, query, consentFilter, boothFilter]);

  useEffect(() => {
    setPage(0);
  }, [query, consentFilter, boothFilter]);

  const pagedContacts = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredContacts.slice(start, start + PAGE_SIZE);
  }, [filteredContacts, page]);

  const previewMember = useMemo(() => {
    if (previewMemberId) {
      const found = contacts.find((c) => String(c.id) === String(previewMemberId));
      if (found) return found;
    }
    return optedInContacts[0] || contacts[0] || { full_name: 'Citizen' };
  }, [previewMemberId, contacts, optedInContacts]);

  async function handleImageSelect(file) {
    if (!file) return;
    setAttachedFile(file);
    setUploadingImage(true);
    try {
      const b64 = await fileToBase64(file);
      setAttachedPreview(b64);
      const res = await api.uploadWhatsAppImage(b64);
      setAttachedImageUrl(res.image_url || '');
    } catch (err) {
      alert(err.message || 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  }

  function handleRemoveImage() {
    setAttachedFile(null);
    setAttachedPreview('');
    setAttachedImageUrl('');
  }

  async function handleNativeShareImage() {
    if (!attachedFile) return;
    const baseText = messageText.replace(/\{name\}/gi, 'Citizen').trim();
    if (navigator.canShare && navigator.canShare({ files: [attachedFile] })) {
      try {
        await navigator.share({
          files: [attachedFile],
          text: baseText,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    window.open(buildWaShareUrl(), '_blank', 'noopener,noreferrer');
  }

  function personalizeMessage(memberName) {
    const safeName = String(memberName || 'Citizen').trim();
    const base = messageText.replace(/\{name\}/gi, safeName);
    if (attachedImageUrl && includeImageLink) {
      return `${base}\n\n🖼️ ${attachedImageUrl}`;
    }
    return base;
  }

  function buildWaShareUrl() {
    const genericText = personalizeMessage('Citizen');
    return `https://wa.me/?text=${encodeURIComponent(genericText)}`;
  }

  function buildPersonalWaUrl(contact) {
    const text = personalizeMessage(contact.full_name);
    return `https://wa.me/${contact.wa_digits}?text=${encodeURIComponent(text)}`;
  }

  function buildMultiWaUrl() {
    const targetList = selectedOptedInContacts.length > 0 ? selectedOptedInContacts : optedInContacts;
    const digits = targetList.map((c) => c.wa_digits).filter(Boolean).join(',');
    const text = personalizeMessage('Citizen');
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  const filteredOptedIn = useMemo(
    () => filteredContacts.filter((c) => c.opted_in),
    [filteredContacts]
  );

  const allFilteredSelected =
    filteredOptedIn.length > 0 && filteredOptedIn.every((c) => selectedIds.has(c.id));

  const selectedOptedInContacts = useMemo(
    () => contacts.filter((c) => c.opted_in && selectedIds.has(c.id)),
    [contacts, selectedIds]
  );

  function toggleSelectMember(contact) {
    if (!contact.opted_in) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(contact.id)) next.delete(contact.id);
      else next.add(contact.id);
      return next;
    });
  }

  function handleSelectAllFiltered() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredOptedIn.forEach((c) => next.delete(c.id));
      } else {
        filteredOptedIn.forEach((c) => next.add(c.id));
      }
      return next;
    });
  }

  function openWhatsAppForRecipient(recipient) {
    if (!recipient) return;
    window.open(buildPersonalWaUrl(recipient), '_blank', 'noopener,noreferrer');
  }

  function handleStartMessaging() {
    if (selectedOptedInContacts.length === 0) {
      alert('Please select at least one opted-in member first.');
      return;
    }
    if (!messageText.trim()) {
      alert('Please enter a greeting message first.');
      return;
    }
    const initialQueue = selectedOptedInContacts.map((c, idx) => ({
      ...c,
      queueStatus: idx === 0 ? 'opened' : 'pending',
    }));
    setQueue(initialQueue);
    setQueueIndex(0);
    setQueuePaused(false);
    openWhatsAppForRecipient(initialQueue[0]);
  }

  function handleNextMember() {
    if (queuePaused) return;
    const nextIdx = queueIndex + 1;
    setQueue((prev) =>
      prev.map((item, idx) => {
        if (idx === queueIndex && item.queueStatus === 'pending') {
          return { ...item, queueStatus: 'opened' };
        }
        if (idx === nextIdx) {
          return { ...item, queueStatus: 'opened' };
        }
        return item;
      })
    );
    setQueueIndex(nextIdx);
    if (nextIdx < queue.length) {
      openWhatsAppForRecipient(queue[nextIdx]);
    }
  }

  function handleSkipMember() {
    if (queuePaused) return;
    const nextIdx = queueIndex + 1;
    setQueue((prev) =>
      prev.map((item, idx) => {
        if (idx === queueIndex) return { ...item, queueStatus: 'skipped' };
        if (idx === nextIdx) return { ...item, queueStatus: 'opened' };
        return item;
      })
    );
    setQueueIndex(nextIdx);
    if (nextIdx < queue.length) {
      openWhatsAppForRecipient(queue[nextIdx]);
    }
  }

  function handleTogglePauseQueue() {
    setQueuePaused((p) => !p);
  }

  function handleStopQueue() {
    setQueue([]);
    setQueueIndex(0);
    setQueuePaused(false);
  }

  const queueOpenedCount = queue.filter((q) => q.queueStatus === 'opened').length;
  const queueSkippedCount = queue.filter((q) => q.queueStatus === 'skipped').length;
  const queuePendingList = queue.filter((q) => q.queueStatus === 'pending');
  const queueProcessedCount = queueOpenedCount + queueSkippedCount;
  const queueProgressPct = queue.length > 0 ? Math.round((queueProcessedCount / queue.length) * 100) : 0;
  const currentRecipient = queueIndex < queue.length ? queue[queueIndex] : null;

  async function handleToggleConsent(contact) {
    const nextOptedIn = !contact.opted_in;
    setSavingConsentId(contact.id);
    try {
      await api.setWhatsAppConsent({
        resident_id: contact.id,
        full_name: contact.full_name,
        phone_e164: contact.phone_e164,
        opted_in: nextOptedIn,
        reason: nextOptedIn ? 'Opted back in by Admin' : 'Marked Opt-Out by Admin',
      });
      setContacts((prev) =>
        prev.map((c) => (c.id === contact.id ? { ...c, opted_in: nextOptedIn } : c))
      );
      setConsentLogs((prev) => [
        {
          id: `local-${Date.now()}`,
          created_at: new Date().toISOString(),
          actor_name: 'Ward Admin',
          full_name: contact.full_name,
          phone: contact.phone_e164,
          opted_in: nextOptedIn,
          reason: nextOptedIn ? 'Opted back in by Admin' : 'Marked Opt-Out by Admin',
        },
        ...prev,
      ]);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingConsentId(null);
    }
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleExportCsv() {
    if (optedInContacts.length === 0) {
      alert('No opted-in contacts available to export.');
      return;
    }
    const header = ['Name', 'Mobile (+91)', 'EPIC ID', 'Booth', 'Door No', 'Consent'];
    const rows = optedInContacts.map((c) =>
      [
        `"${String(c.full_name).replace(/"/g, '""')}"`,
        `"${c.phone_e164}"`,
        `"${c.epic_id}"`,
        `"${c.booth_no}"`,
        `"${c.door_no}"`,
        '"Opted-In"',
      ].join(',')
    );
    downloadFile(
      `ward24_whatsapp_opted_in_${new Date().toISOString().slice(0, 10)}.csv`,
      '\uFEFF' + [header.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8;'
    );
  }

  function handleCopyMessage() {
    navigator.clipboard?.writeText(personalizeMessage('Citizen')).then(() => {
      setCopiedType('msg');
      setTimeout(() => setCopiedType(''), 2000);
    });
  }

  function handleCopyAllPhones() {
    if (optedInContacts.length === 0) return;
    const list = optedInContacts.map((c) => c.phone_e164).join(', ');
    navigator.clipboard?.writeText(list).then(() => {
      setCopiedType('phones');
      setTimeout(() => setCopiedType(''), 2500);
    });
  }

  const BROADCAST_BATCH_SIZE = 256;
  const broadcastBatches = useMemo(() => {
    const batches = [];
    for (let i = 0; i < optedInContacts.length; i += BROADCAST_BATCH_SIZE) {
      batches.push({
        index: batches.length,
        label: `List ${batches.length + 1} (${i + 1}–${Math.min(i + BROADCAST_BATCH_SIZE, optedInContacts.length)})`,
        tag: `W24-L${batches.length + 1}`,
        contacts: optedInContacts.slice(i, i + BROADCAST_BATCH_SIZE),
      });
    }
    return batches;
  }, [optedInContacts]);

  function downloadVcfBatch(batch) {
    if (!batch || batch.contacts.length === 0) return;
    const dateTag = new Date().toISOString().slice(0, 10);
    const vcards = batch.contacts.map((c) => {
      const cleanName = String(c.full_name || 'Ward 24 Member').replace(/[\r\n;]/g, ' ');
      return [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${cleanName} (${batch.tag})`,
        `N:;${cleanName};;;`,
        `TEL;TYPE=CELL:${c.phone_e164}`,
        `NOTE:Ward 24 ${batch.tag} | Booth ${c.booth_no || '-'} | EPIC ${c.epic_id || '-'} | Opted-In`,
        'END:VCARD',
      ].join('\r\n');
    });
    downloadFile(
      `ward24_broadcast_${batch.tag.toLowerCase()}_${dateTag}.vcf`,
      vcards.join('\r\n'),
      'text/vcard;charset=utf-8;'
    );
  }

  function handleExportVcf() {
    if (broadcastBatches.length === 0) {
      alert('No opted-in contacts available to export.');
      return;
    }
    broadcastBatches.forEach((b) => downloadVcfBatch(b));
  }

  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / PAGE_SIZE));

  return (
    <div className="space-y-5">
      {/* WhatsApp Green Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#075E54] via-[#128C7E] to-[#075E54] text-white p-5 shadow-sm border border-emerald-700/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-[#25D366] text-white shadow-xs shrink-0">
              <MessageCircle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-extrabold text-base sm:text-lg tracking-tight">
                WhatsApp Bulk Greetings Manager
              </h2>
              <p className="text-xs text-emerald-100 mt-0.5">
                Free wa.me &amp; Broadcast List workflow &bull; Indian +91 support &bull; Duplicate-free &amp; Consent-tracked
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadContacts}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Contacts
          </button>
        </div>

        <div className="mt-3.5 rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-50">
          <Info className="w-4 h-4 text-[#25D366] shrink-0 mt-0.5" />
          <span>
            <strong>Zero-Cost Direct WhatsApp Sending:</strong> No paid APIs or third-party subscriptions are used.
            Final recipient selection and message sending take place directly inside <strong>WhatsApp</strong> via{' '}
            <code className="bg-black/20 px-1 rounded">wa.me</code> links or your imported Broadcast List.
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-700 font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">Total Members</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-0.5 tabular-nums">{contacts.length}</p>
          </div>
          <span className="p-2.5 rounded-xl bg-emerald-50 text-[#075E54]">
            <Users className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-emerald-700">Opted-In (+91)</p>
            <p className="text-2xl font-extrabold text-[#128C7E] mt-0.5 tabular-nums">{optedInContacts.length}</p>
          </div>
          <span className="p-2.5 rounded-xl bg-[#DCF8C6] text-[#075E54]">
            <UserCheck className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-rose-600">Opted-Out</p>
            <p className="text-2xl font-extrabold text-rose-700 mt-0.5 tabular-nums">{optedOutCount}</p>
          </div>
          <span className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
            <UserX className="w-5 h-5" />
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">Duplicates Skipped</p>
            <p className="text-2xl font-extrabold text-slate-800 mt-0.5 tabular-nums">{duplicatesRemoved}</p>
          </div>
          <span className="p-2.5 rounded-xl bg-slate-100 text-slate-700">
            <ShieldCheck className="w-5 h-5" />
          </span>
        </div>
      </div>

      {/* Editor + WhatsApp-Style Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Message Editor & Export Actions */}
        <section className="lg:col-span-7 bg-white rounded-3xl border border-emerald-200/80 shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#128C7E]" />
              Greeting Message Editor
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {GREETING_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setMessageText(tpl.text)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#075E54] text-[11px] font-bold cursor-pointer transition"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
              <span>
                Use <code className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#075E54] font-bold">{'{name}'}</code> to
                personalize each member&rsquo;s greeting
              </span>
              <span className="font-mono">{messageText.length} chars</span>
            </div>
            <textarea
              rows={5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Write your greeting message here..."
              className="w-full rounded-2xl border border-slate-300 bg-slate-50/70 focus:bg-white px-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#25D366]"
            />
          </div>

          {/* Attach Image / Poster (Optional) */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 text-[#075E54] text-xs font-bold cursor-pointer transition shadow-2xs">
                <ImagePlus className="w-4 h-4 text-[#128C7E]" />
                {uploadingImage
                  ? 'Uploading Image...'
                  : attachedPreview
                  ? 'Change Image / Poster'
                  : 'Attach Image / Poster (Optional)'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleImageSelect(e.target.files?.[0])}
                />
              </label>

              {attachedPreview && (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeImageLink}
                    onChange={(e) => setIncludeImageLink(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-[#128C7E]"
                  />
                  Include Image Link in WhatsApp Text
                </label>
              )}
            </div>

            {attachedPreview && (
              <div className="flex items-center gap-3">
                <div className="relative inline-block shrink-0">
                  <img
                    src={attachedPreview}
                    alt="Greeting attachment"
                    className="w-20 h-16 object-cover rounded-xl border-2 border-[#25D366]"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute -top-1.5 -right-1.5 p-1 rounded-full bg-rose-600 text-white shadow cursor-pointer"
                    title="Remove image"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="min-w-0 text-[11px] text-slate-600 space-y-1">
                  <p className="font-bold text-[#075E54]">
                    {uploadingImage
                      ? 'Uploading to cloud storage...'
                      : attachedImageUrl
                      ? 'Image ready for WhatsApp & preview ✓'
                      : 'Image attached'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    On mobile, use <strong>Share Image + Text</strong> to send the photo directly in WhatsApp. On desktop, the image link is included in the message.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* 1-Click Share to Broadcast / Group + Sequential Queue + Copy + Export */}
          <div className="pt-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {attachedFile && (
                <button
                  type="button"
                  onClick={handleNativeShareImage}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs sm:text-sm font-extrabold shadow-xs cursor-pointer transition"
                >
                  <Share2 className="w-4 h-4" />
                  Share Image + Text (Mobile App)
                </button>
              )}

              <a
                href={buildWaShareUrl()}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs sm:text-sm font-extrabold shadow-xs transition"
              >
                <Send className="w-4 h-4" />
                1-Click Share to Broadcast / Group ({optedInContacts.length} Members)
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>

              <a
                href={buildMultiWaUrl()}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#128C7E] hover:bg-[#0f766a] text-white text-xs sm:text-sm font-extrabold shadow-xs transition"
                title="Opens wa.me/91...,91...?text=..."
              >
                <Users className="w-4 h-4" />
                Multi-Number wa.me Link (
                {selectedOptedInContacts.length > 0
                  ? `${selectedOptedInContacts.length} Selected`
                  : `All ${optedInContacts.length}`}
                )
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>

              <button
                type="button"
                onClick={handleStartMessaging}
                disabled={selectedOptedInContacts.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] disabled:opacity-45 text-white text-xs sm:text-sm font-extrabold shadow-xs cursor-pointer transition"
              >
                <Play className="w-4 h-4 text-[#25D366]" />
                1-by-1 Queue ({selectedOptedInContacts.length} Selected)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyMessage}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer transition"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedType === 'msg' ? 'Message Copied ✓' : 'Copy Message'}
              </button>

              <button
                type="button"
                onClick={handleCopyAllPhones}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer transition"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedType === 'phones' ? 'All +91 Numbers Copied ✓' : `Copy All +91 Numbers (${optedInContacts.length})`}
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 text-[#075E54] text-xs font-bold cursor-pointer transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export CSV ({optedInContacts.length})
              </button>

              <button
                type="button"
                onClick={handleExportVcf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-bold cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5" />
                Download Broadcast .VCF ({optedInContacts.length})
              </button>
            </div>
          </div>
          <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3 text-[11px] text-slate-700 space-y-2">
            <p className="font-bold text-[#075E54]">
              WhatsApp Broadcast Limit is 256 Contacts per List ({broadcastBatches.length}{' '}
              {broadcastBatches.length === 1 ? 'List' : 'Lists'} needed for {optedInContacts.length} members):
            </p>
            <p>
              <strong>1.</strong> Download each 256-contact <strong>.VCF</strong> batch below and import into your phone
              (tagged <code className="bg-white px-1 rounded">W24-L1</code>,{' '}
              <code className="bg-white px-1 rounded">W24-L2</code>, etc.).{' '}
              <strong>2.</strong> In WhatsApp &rarr; <em>New Broadcast</em>, search <code className="bg-white px-1 rounded">W24-L1</code>{' '}
              to create Broadcast List 1 (repeat for L2, L3...).{' '}
              <strong>3.</strong> Click <strong>1-Click Share to Broadcast / Group</strong> and select your Broadcast
              Lists (or a Ward 24 Group/Community for unlimited members in 1 tap).
            </p>
            {broadcastBatches.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {broadcastBatches.map((b) => (
                  <button
                    key={b.tag}
                    type="button"
                    onClick={() => downloadVcfBatch(b)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-300 text-[#075E54] font-bold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    {b.label} ({b.tag})
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right: WhatsApp-Style Live Preview */}
        <section className="lg:col-span-5 bg-white rounded-3xl border border-emerald-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#075E54] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#25D366] text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                {(previewMember?.full_name || 'C').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{previewMember?.full_name || 'Citizen'}</p>
                <p className="text-[10px] text-emerald-200 truncate">
                  {previewMember?.phone_e164 || '+91 • WhatsApp Preview'}
                </p>
              </div>
            </div>
            <select
              value={previewMemberId}
              onChange={(e) => setPreviewMemberId(e.target.value)}
              className="rounded-lg bg-white/15 border border-white/20 text-white text-[11px] px-2 py-1 max-w-[140px]"
              title="Preview as member"
            >
              <option value="" className="text-slate-900">
                Preview: First Member
              </option>
              {optedInContacts.slice(0, 40).map((c) => (
                <option key={c.id} value={c.id} className="text-slate-900">
                  {c.full_name}
                </option>
              ))}
            </select>
          </div>

          {/* Chat Bubble Area */}
          <div className="flex-1 bg-[#ECE5DD] p-4 sm:p-5 flex flex-col justify-end min-h-[220px]">
            <div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-xs bg-[#DCF8C6] border border-emerald-200/70 px-3.5 py-2.5 shadow-xs space-y-1.5">
              {attachedPreview && (
                <img
                  src={attachedPreview}
                  alt="WhatsApp Attachment Preview"
                  className="w-full max-h-44 object-cover rounded-xl border border-emerald-200/60"
                />
              )}
              <p className="text-xs sm:text-sm text-slate-900 whitespace-pre-wrap leading-relaxed break-words">
                {personalizeMessage(previewMember?.full_name || 'Citizen')}
              </p>
              <div className="flex items-center justify-end gap-1 text-[10px] text-slate-500">
                <span>
                  {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Sequential Messaging Queue Panel */}
      {queue.length > 0 && (
        <section className="bg-white rounded-3xl border-2 border-[#25D366] shadow-md overflow-hidden">
          <div className="bg-[#075E54] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#25D366]" />
                Sequential WhatsApp Messaging Queue
              </h3>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                {queueProcessedCount} of {queue.length} processed ({queueOpenedCount} opened in WhatsApp &bull;{' '}
                {queueSkippedCount} skipped &bull; {queuePendingList.length} pending)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePauseQueue}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  queuePaused
                    ? 'bg-[#25D366] text-white hover:bg-[#1ebe5d]'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                {queuePaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {queuePaused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={handleStopQueue}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer transition"
              >
                <Square className="w-3.5 h-3.5" />
                End Queue
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-2 w-full bg-emerald-100">
            <div
              className="h-full bg-[#25D366] transition-all duration-300"
              style={{ width: `${queueProgressPct}%` }}
            />
          </div>

          <div className="p-5 space-y-4">
            {currentRecipient ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#128C7E]">
                      Current Recipient ({queueIndex + 1} of {queue.length})
                      {queuePaused ? ' — PAUSED' : ''}
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900">
                      {currentRecipient.full_name}
                      {currentRecipient.telugu_name ? ` (${currentRecipient.telugu_name})` : ''}
                    </h4>
                    <p className="text-xs text-slate-600 font-mono">
                      {currentRecipient.phone_e164}
                      {currentRecipient.epic_id ? ` · ${currentRecipient.epic_id}` : ''}
                      {currentRecipient.booth_no ? ` · Booth ${currentRecipient.booth_no}` : ''}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-[#075E54] text-[11px] font-bold">
                    {currentRecipient.queueStatus === 'opened' ? 'Opened in WhatsApp' : 'Pending'}
                  </span>
                </div>

                <div className="rounded-xl bg-[#DCF8C6] border border-emerald-200 p-3 text-xs text-slate-900 whitespace-pre-wrap">
                  {personalizeMessage(currentRecipient.full_name)}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={queuePaused}
                    onClick={() => openWhatsAppForRecipient(currentRecipient)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 disabled:opacity-45 text-[#075E54] text-xs font-bold cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Re-open in WhatsApp
                  </button>
                  <button
                    type="button"
                    disabled={queuePaused}
                    onClick={handleSkipMember}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-45 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Skip Member
                  </button>
                  <button
                    type="button"
                    disabled={queuePaused}
                    onClick={handleNextMember}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] disabled:opacity-45 text-white text-xs sm:text-sm font-extrabold shadow-xs cursor-pointer ml-auto"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {queueIndex + 1 < queue.length ? 'Next Member →' : 'Finish Queue ✓'}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500">
                  Send the prefilled message inside WhatsApp, then return here and click <strong>Next Member</strong>.
                  Messages are marked as <em>Opened in WhatsApp</em> (not delivered, since WhatsApp does not provide delivery confirmation).
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center space-y-1">
                <p className="text-sm font-extrabold text-[#075E54]">
                  Queue Completed ({queueOpenedCount} opened in WhatsApp, {queueSkippedCount} skipped)
                </p>
                <p className="text-xs text-slate-600">
                  You can select another batch of members or click End Queue to close this panel.
                </p>
              </div>
            )}

            {/* Pending Recipients Preview */}
            {queuePendingList.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Pending Recipients ({queuePendingList.length})
                </p>
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
                  {queuePendingList.map((p) => (
                    <div key={p.id} className="px-3 py-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 truncate">{p.full_name}</span>
                      <span className="font-mono text-slate-500 shrink-0">{p.phone_e164}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Member Directory with Selection Checkboxes, Select All & Consent Controls */}
      <section className="bg-white rounded-3xl border border-emerald-200/80 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#075E54] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={handleSelectAllFiltered}
                  className="w-4 h-4 rounded border-emerald-400 text-[#128C7E] cursor-pointer"
                />
                Select All ({filteredOptedIn.length})
              </label>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                  Registered Members ({filteredContacts.length} matching)
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedOptedInContacts.length} opted-in selected &bull; Mobile numbers used directly without saving contacts
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedOptedInContacts.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Clear ({selectedOptedInContacts.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleStartMessaging}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-extrabold shadow-xs cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start Messaging
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowConsentLogs((s) => !s)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                Consent Logs ({consentLogs.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, +91 mobile, EPIC ID, or door no..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3.5 py-2 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#25D366]"
              />
            </div>
            <select
              value={consentFilter}
              onChange={(e) => setConsentFilter(e.target.value)}
              className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700"
            >
              <option value="all">All Consent Status</option>
              <option value="opted_in">Opted-In Only</option>
              <option value="opted_out">Opted-Out Only</option>
            </select>
            <select
              value={boothFilter}
              onChange={(e) => setBoothFilter(e.target.value)}
              className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700"
            >
              <option value="all">All Booths</option>
              {booths.map((b) => (
                <option key={b} value={b}>
                  Booth {b}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Consent & Opt-Out Audit Log Drawer */}
        {showConsentLogs && (
          <div className="bg-emerald-50/50 border-b border-emerald-200 p-4 space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#075E54]">
              Recent Consent &amp; Opt-Out Records
            </h4>
            {consentLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No opt-out or consent changes recorded yet.</p>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-emerald-100 bg-white rounded-2xl border border-emerald-200">
                {consentLogs.map((l) => (
                  <div key={l.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900">{l.full_name || l.phone}</span>{' '}
                      <span className="font-mono text-slate-500">{l.phone}</span>
                      <span className="text-slate-400"> · {l.reason}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        l.opted_in ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {l.opted_in ? 'Opted In' : 'Opted Out'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Member Rows */}
        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading registered members from Supabase...</div>
          ) : pagedContacts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No matching members with valid +91 mobile numbers.</div>
          ) : (
            pagedContacts.map((c) => (
              <div
                key={c.id}
                className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-emerald-50/30 transition"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={c.opted_in && selectedIds.has(c.id)}
                    disabled={!c.opted_in}
                    onChange={() => toggleSelectMember(c)}
                    className="mt-1 w-4 h-4 rounded border-slate-300 text-[#128C7E] cursor-pointer disabled:opacity-35 shrink-0"
                    title={c.opted_in ? 'Select for sequential greeting queue' : 'Opted-out members cannot be selected'}
                  />
                  <div className="min-w-0 flex-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                      {c.full_name}
                    </span>
                    {c.telugu_name && (
                      <span className="text-[11px] text-slate-500 truncate">({c.telugu_name})</span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        c.opted_in
                          ? 'bg-emerald-50 text-[#075E54] border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {c.opted_in ? <Check className="w-3 h-3" /> : <UserX className="w-3 h-3" />}
                      {c.opted_in ? 'Opted-In' : 'Opted-Out'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                    <span className="font-mono font-bold text-[#128C7E]">{c.phone_e164}</span>
                    {c.epic_id ? ` · ${c.epic_id}` : ''}
                    {c.booth_no ? ` · Booth ${c.booth_no}` : ''}
                    {c.door_no ? ` · Door ${c.door_no}` : ''}
                  </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {c.opted_in ? (
                    <a
                      href={buildPersonalWaUrl(c)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold shadow-xs transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Send Greeting
                    </a>
                  ) : (
                    <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-400 text-xs font-bold cursor-not-allowed">
                      Opted Out
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={savingConsentId === c.id}
                    onClick={() => handleToggleConsent(c)}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
                      c.opted_in
                        ? 'bg-white hover:bg-rose-50 border-slate-200 text-slate-600 hover:text-rose-700'
                        : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-[#075E54]'
                    }`}
                  >
                    {savingConsentId === c.id ? '...' : c.opted_in ? 'Opt-Out' : 'Re-Opt-In'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pagination */}
        {filteredContacts.length > PAGE_SIZE && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page <strong>{page + 1}</strong> of <strong>{totalPages}</strong> ({filteredContacts.length} members)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 font-semibold cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page + 1 >= totalPages}
                className="px-3 py-1 rounded bg-[#075E54] text-white disabled:opacity-40 font-semibold cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

