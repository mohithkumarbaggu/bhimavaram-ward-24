import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  HeartPulse,
  Hospital,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  ScanFace,
  Shield,
  Stethoscope,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api, assetUrl } from '../api';
import { fileToBase64 } from './AadhaarSection';
import WhatsAppGreetingManager from './WhatsAppGreetingManager';
import {
  MEDICAL_QUESTIONS,
  formatCampDate,
  parseHealthRecord,
  serializeHealthNotes,
} from '../utils/healthCamp';

const DEFAULT_ALERTS = [
  {
    id: 'default-1',
    title: 'Ward 24 Free Medical & Eye Camp',
    category: 'Health',
    booth_no: 'All Booths',
    message: 'Free BP, Diabetes checkup and medicines at Ward 24 Sachivalayam from 9:00 AM to 1:00 PM.',
    created_at: null,
    isDefault: true,
  },
  {
    id: 'default-2',
    title: 'Drinking Water Supply Timing Notice',
    category: 'Water & Power',
    booth_no: 'Booth 24/1 & 24/2',
    message: 'Morning municipal water supply will be released at 6:30 AM. Please keep storage ready.',
    created_at: null,
    isDefault: true,
  },
];

const HEALTH_HELPLINES = [
  {
    title: '108 Ambulance',
    subtitle: '24x7 Emergency Medical',
    phone: '108',
    icon: Ambulance,
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    title: '104 Health Desk',
    subtitle: 'AP Medical Advice & Tele-Health',
    phone: '104',
    icon: Phone,
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    title: 'Bhimavaram UPHC',
    subtitle: 'Ward 24 Primary Health Centre',
    phone: '08816-224100',
    icon: Hospital,
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    title: 'NTR Vaidya Seva',
    subtitle: 'Aarogyasri Health Card Support',
    phone: '1800-599-1111',
    icon: HeartPulse,
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
];

export default function OthersView({
  isAdmin = true,
  session,
  onNavigateTab,
  onOpenScanner,
  onLock,
}) {
  const [selectedCategory, setSelectedCategory] = useState(null); // null | 'health' | 'alerts' | 'helplines'
  const [healthSection, setHealthSection] = useState(null); // null | 'enrolled' | 'checklist' | 'whatsapp' | 'prescriptions' | 'alerts'
  const [enrolledFilter, setEnrolledFilter] = useState('all'); // 'all' | 'completed' | 'pending'
  const [rxVoter, setRxVoter] = useState(null);
  const [rxDraft, setRxDraft] = useState('');
  const [savingRx, setSavingRx] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [healthRequests, setHealthRequests] = useState([]);
  const [totalWardMembers, setTotalWardMembers] = useState(0);
  const [loading, setLoading] = useState(true);

  // New Alert Form (Admin)
  const [showAlertForm, setShowAlertForm] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertCategory, setAlertCategory] = useState('Urgent');
  const [alertBooth, setAlertBooth] = useState('All Booths');
  const [alertMessage, setAlertMessage] = useState('');
  const [savingAlert, setSavingAlert] = useState(false);

  // Health Service Request Form
  const [citizenName, setCitizenName] = useState('');
  const [epicId, setEpicId] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceType, setServiceType] = useState('Medical Camp / Checkup');
  const [notes, setNotes] = useState('');
  const [campCompleted, setCampCompleted] = useState(false);
  const [savingHealth, setSavingHealth] = useState(false);
  const [healthSuccess, setHealthSuccess] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState(
    'Bhimavaram Ward 24 Free Medical & Health Camp Alert: Please visit Ward 24 Sachivalayam (9:00 AM - 1:00 PM) with your Voter ID / Aadhaar for free health checkup & medicines.'
  );

  // Linewise Voter Health Camp Checklist State
  const [campVoters, setCampVoters] = useState([]);
  const [campVotersTotal, setCampVotersTotal] = useState(0);
  const [campQuery, setCampQuery] = useState('');
  const [campCheckFilter, setCampCheckFilter] = useState('all'); // 'all' | 'checked' | 'unchecked'
  const [campPage, setCampPage] = useState(0);
  const [campLoading, setCampLoading] = useState(false);
  const [selectedVoterForProblem, setSelectedVoterForProblem] = useState(null);
  const [campDateDraft, setCampDateDraft] = useState(() => new Date().toISOString().slice(0, 10));
  const [questionsDraft, setQuestionsDraft] = useState({});
  const [problemDraft, setProblemDraft] = useState('');
  const [rxModalDraft, setRxModalDraft] = useState('');
  const [rxImageUrlDraft, setRxImageUrlDraft] = useState('');
  const [rxImageB64Draft, setRxImageB64Draft] = useState('');
  const [medicalPhotoLightbox, setMedicalPhotoLightbox] = useState(null);
  const [savingVoterCamp, setSavingVoterCamp] = useState(false);
  const [shareAlertText, setShareAlertText] = useState('');

  async function loadCampVoters(targetPage = campPage, queryStr = campQuery) {
    setCampLoading(true);
    try {
      const res = await api.listResidents({ q: queryStr, limit: 50, offset: targetPage * 50 });
      setCampVoters(res.items || []);
      setCampVotersTotal(res.total || 0);
    } catch {
      setCampVoters([]);
    } finally {
      setCampLoading(false);
    }
  }

  useEffect(() => {
    if (selectedCategory === 'health') {
      setCampPage(0);
      const t = setTimeout(() => loadCampVoters(0, campQuery), 200);
      return () => clearTimeout(t);
    }
  }, [selectedCategory, campQuery]);

  useEffect(() => {
    if (selectedCategory === 'health' && campPage > 0) {
      loadCampVoters(campPage, campQuery);
    }
  }, [campPage]);

  function findAllHealthRecordsForVoter(v) {
    const epic = String(v.epic_id || '').trim().toUpperCase();
    const name = String(v.full_name || '').trim().toLowerCase();
    return healthRequests.filter(
      (r) =>
        (r.resident_id && v.id && Number(r.resident_id) === Number(v.id)) ||
        (epic && String(r.epic_id || '').trim().toUpperCase() === epic) ||
        (!epic && String(r.citizen_name || '').trim().toLowerCase() === name)
    );
  }

  function findHealthRecordForVoter(v) {
    return findAllHealthRecordsForVoter(v)[0];
  }

  function openMedicalModal(v) {
    const existing = findHealthRecordForVoter(v);
    const parsed = parseHealthRecord(existing);
    setSelectedVoterForProblem(v);
    setCampDateDraft(parsed.campDate || new Date().toISOString().slice(0, 10));
    setQuestionsDraft(parsed.questions || {});
    setProblemDraft(parsed.problems || '');
    setRxModalDraft(existing?.prescription || '');
    setRxImageUrlDraft(parsed.prescriptionUrl || '');
    setRxImageB64Draft('');
  }

  async function handlePrescriptionFileChange(file) {
    if (!file) return;
    try {
      const b64 = await fileToBase64(file);
      setRxImageB64Draft(b64);
    } catch {
      alert('Failed to read prescription image.');
    }
  }

  async function handleSaveMedicalModal(nextStatus) {
    if (!selectedVoterForProblem) return;
    const v = selectedVoterForProblem;
    setSavingVoterCamp(true);
    try {
      const existing = findHealthRecordForVoter(v);
      const serializedNotes = serializeHealthNotes({
        campDate: campDateDraft,
        questions: questionsDraft,
        problems: problemDraft,
        prescriptionUrl: rxImageUrlDraft,
      });
      const rxText = rxModalDraft.trim();
      const existingDate = existing ? parseHealthRecord(existing).campDate : '';
      const isSameCampDate = existing && (!existingDate || existingDate === campDateDraft);

      if (isSameCampDate) {
        await api.updateHealthRequestStatus(
          existing.id,
          nextStatus,
          serializedNotes,
          rxText,
          rxImageB64Draft || undefined
        );
      } else {
        await api.createHealthRequest({
          resident_id: v.id,
          citizen_name: v.full_name,
          epic_id: v.epic_id || '',
          phone: v.phone || '',
          service_type: `Medical Camp (${campDateDraft})`,
          notes: serializedNotes,
          prescription: rxText,
          ...(rxImageB64Draft ? { prescription_image_base64: rxImageB64Draft } : {}),
          status: nextStatus,
        });
      }
      await loadServices();
      setSelectedVoterForProblem(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingVoterCamp(false);
    }
  }

  async function handleVoterCampCheck(v, nextChecked, customProblem = undefined) {
    setSavingVoterCamp(true);
    try {
      const existing = findHealthRecordForVoter(v);
      const nextStatus = nextChecked ? 'completed' : 'pending';
      const problemText =
        customProblem !== undefined
          ? customProblem
          : existing?.notes || serializeHealthNotes({
              campDate: new Date().toISOString().slice(0, 10),
              questions: {},
              problems: '',
            });

      if (existing) {
        await api.updateHealthRequestStatus(existing.id, nextStatus, problemText);
        setHealthRequests((prev) =>
          prev.map((item) =>
            item.id === existing.id
              ? { ...item, status: nextStatus, notes: problemText }
              : item
          )
        );
      } else {
        await api.createHealthRequest({
          resident_id: v.id,
          citizen_name: v.full_name,
          epic_id: v.epic_id || '',
          phone: v.phone || '',
          service_type: 'Medical Camp / Checkup',
          notes: problemText,
          status: nextStatus,
        });
        await loadServices();
      }
      setSelectedVoterForProblem(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingVoterCamp(false);
    }
  }

  function openWhatsApp(phoneStr, msgText) {
    const digits = String(phoneStr || '').replace(/\D/g, '');
    const target = digits.length === 10 ? `91${digits}` : digits;
    const encoded = encodeURIComponent(msgText);
    const url = target ? `https://wa.me/${target}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function loadServices() {
    setLoading(true);
    try {
      const [res, statsRes] = await Promise.all([
        api.getWardServices(),
        api.getStats().catch(() => null),
      ]);
      setAlerts(res.alerts || []);
      setHealthRequests(res.health_requests || []);
      if (statsRes?.total_residents) setTotalWardMembers(statsRes.total_residents);
    } catch {
      setAlerts([]);
      setHealthRequests([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadServices();
  }, []);

  async function handlePostAlert(e) {
    e.preventDefault();
    if (!alertTitle.trim() || !alertMessage.trim()) return;
    setSavingAlert(true);
    try {
      await api.createWardAlert({
        title: alertTitle.trim(),
        category: alertCategory,
        booth_no: alertBooth,
        message: alertMessage.trim(),
      });
      setAlertTitle('');
      setAlertMessage('');
      setShowAlertForm(false);
      await loadServices();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingAlert(false);
    }
  }

  async function handleDeleteAlert(id) {
    if (!confirm('Delete this alert message?')) return;
    try {
      await api.deleteWardAlert(id);
      await loadServices();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleHealthSubmit(e) {
    e.preventDefault();
    if (!citizenName.trim()) return;
    setSavingHealth(true);
    setHealthSuccess('');
    try {
      await api.createHealthRequest({
        citizen_name: citizenName.trim(),
        epic_id: epicId.trim().toUpperCase(),
        phone: phone.trim(),
        service_type: serviceType,
        notes: notes.trim(),
        status: campCompleted ? 'completed' : 'pending',
      });
      setCitizenName('');
      setEpicId('');
      setPhone('');
      setNotes('');
      setCampCompleted(false);
      setHealthSuccess('Health service request submitted successfully!');
      setTimeout(() => setHealthSuccess(''), 5000);
      await loadServices();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingHealth(false);
    }
  }

  async function toggleHealthStatus(reqItem) {
    const prevStatus = reqItem.status || 'pending';
    const nextStatus = prevStatus === 'completed' ? 'pending' : 'completed';
    setHealthRequests((prev) =>
      prev.map((item) => (item.id === reqItem.id ? { ...item, status: nextStatus } : item))
    );
    try {
      await api.updateHealthRequestStatus(reqItem.id, nextStatus);
    } catch (err) {
      setHealthRequests((prev) =>
        prev.map((item) => (item.id === reqItem.id ? { ...item, status: prevStatus } : item))
      );
      alert(err.message);
    }
  }

  async function handleSavePrescription(v) {
    setSavingRx(true);
    try {
      const existing = findHealthRecordForVoter(v);
      if (existing) {
        await api.updateHealthRequestStatus(existing.id, undefined, undefined, rxDraft.trim());
        setHealthRequests((prev) =>
          prev.map((item) =>
            item.id === existing.id ? { ...item, prescription: rxDraft.trim() } : item
          )
        );
      } else {
        await api.createHealthRequest({
          citizen_name: v.full_name,
          epic_id: v.epic_id || '',
          phone: v.phone || '',
          service_type: 'Medical Camp / Checkup',
          prescription: rxDraft.trim(),
          status: 'pending',
        });
        await loadServices();
      }
      setRxVoter(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingRx(false);
    }
  }

  const completedHealthCount = healthRequests.filter((r) => r.status === 'completed').length;
  const campCompletionPct =
    healthRequests.length > 0
      ? Math.round((completedHealthCount / healthRequests.length) * 100)
      : 0;

  const displayedAlerts = alerts.length > 0 ? alerts : DEFAULT_ALERTS;

  // 1. Category Icons Grid (Default)
  if (!selectedCategory) {
    const categories = [
      {
        id: 'health',
        label: 'Health Services',
        sub: 'Medical help & requests',
        icon: HeartPulse,
        iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        onClick: () => setSelectedCategory('health'),
      },
      {
        id: 'alerts',
        label: 'Alert Messages',
        sub: `${displayedAlerts.length} active notices`,
        icon: Bell,
        iconBg: 'bg-rose-50 text-rose-600 border-rose-200',
        onClick: () => setSelectedCategory('alerts'),
      },
      {
        id: 'helplines',
        label: 'Emergency 108',
        sub: 'Ambulance & 104 desk',
        icon: Ambulance,
        iconBg: 'bg-red-50 text-red-600 border-red-200',
        onClick: () => setSelectedCategory('helplines'),
      },
      {
        id: 'face',
        label: 'Face Scan',
        sub: 'Biometric match',
        icon: ScanFace,
        iconBg: 'bg-[#111827] text-[#FFD100] border-[#111827]',
        onClick: () => onOpenScanner?.('face'),
      },
      {
        id: 'qr',
        label: 'QR Scanner',
        sub: 'Scan e-EPIC QR',
        icon: QrCode,
        iconBg: 'bg-[#FFD100] text-[#111827] border-amber-300',
        onClick: () => onOpenScanner?.('qr'),
      },
      ...(isAdmin
        ? [
            {
              id: 'admin',
              label: 'Admin Panel',
              sub: 'Workers & logs',
              icon: Shield,
              iconBg: 'bg-amber-50 text-amber-800 border-amber-200',
              onClick: () => onNavigateTab?.('admin'),
            },
            {
              id: 'import',
              label: 'Import / Export',
              sub: 'CSV & voter roll',
              icon: FileSpreadsheet,
              iconBg: 'bg-sky-50 text-sky-700 border-sky-200',
              onClick: () => onNavigateTab?.('import'),
            },
          ]
        : []),
      {
        id: 'lock',
        label: 'Lock Portal',
        sub: 'Switch account',
        icon: Lock,
        iconBg: 'bg-slate-100 text-slate-700 border-slate-200',
        onClick: onLock,
      },
    ];

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Ward 24 Services &amp; Tools
            </h2>
            <p className="text-xs text-slate-500">
              Tap any category icon below
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-slate-900 text-[11px] font-bold">
            {session?.displayName || (isAdmin ? 'Ward Admin' : 'Volunteer')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          {categories.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={cat.onClick}
                className="bg-white rounded-3xl border border-slate-200 hover:border-[#FFD100] hover:shadow-md p-4 sm:p-5 flex flex-col items-center text-center gap-2.5 transition cursor-pointer active:scale-[0.98]"
              >
                <span className={`w-14 h-14 rounded-2xl border flex items-center justify-center shadow-xs ${cat.iconBg}`}>
                  <Icon className="w-7 h-7" />
                </span>
                <div>
                  <div className="font-extrabold text-slate-900 text-xs sm:text-sm">
                    {cat.label}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{cat.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. Detail Sub-pages when a Category Icon is tapped
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <button
        type="button"
        onClick={() => setSelectedCategory(null)}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-bold cursor-pointer shadow-xs"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Others
      </button>

      {/* ALERTS SUBPAGE */}
      {selectedCategory === 'alerts' && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
                <Bell className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                  Ward 24 Alert Messages
                </h3>
                <p className="text-xs text-slate-500">
                  Urgent public notices, health camps &amp; civic updates
                </p>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAlertForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                New Alert
              </button>
            )}
          </div>

          {showAlertForm && isAdmin && (
            <form onSubmit={handlePostAlert} className="p-5 bg-amber-50/50 border-b border-amber-200 space-y-3 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  value={alertTitle}
                  onChange={(e) => setAlertTitle(e.target.value)}
                  placeholder="Alert Title (e.g. Blood Donation Camp)"
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                />
                <select
                  value={alertCategory}
                  onChange={(e) => setAlertCategory(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="Urgent">Urgent Alert</option>
                  <option value="Health">Health Notice</option>
                  <option value="Water & Power">Water &amp; Power</option>
                  <option value="Welfare">Welfare / Pension</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <textarea
                  required
                  rows={2}
                  value={alertMessage}
                  onChange={(e) => setAlertMessage(e.target.value)}
                  placeholder="Write clear alert details for Ward 24 citizens..."
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                />
                <div className="space-y-2">
                  <select
                    value={alertBooth}
                    onChange={(e) => setAlertBooth(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="All Booths">All Booths</option>
                    <option value="Booth 24/1">Booth 24/1</option>
                    <option value="Booth 24/2">Booth 24/2</option>
                    <option value="Booth 24/3">Booth 24/3</option>
                  </select>
                  <button
                    type="submit"
                    disabled={savingAlert}
                    className="w-full py-2 rounded-xl bg-[#111827] hover:bg-black text-[#FFD100] text-xs font-bold cursor-pointer"
                  >
                    {savingAlert ? 'Posting...' : 'Publish Alert Message'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Loading alerts...</div>
            ) : (
              displayedAlerts.map((a) => (
                <div key={a.id} className="p-4 sm:px-5 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          a.category === 'Urgent'
                            ? 'bg-rose-100 text-rose-700'
                            : a.category === 'Health'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        {a.category || 'Alert'}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {a.booth_no || 'All Booths'}
                      </span>
                      {a.created_at && (
                        <span className="text-[11px] text-slate-400">
                          {new Date(a.created_at).toLocaleDateString('en-IN')}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm">{a.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{a.message}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setShareAlertText(
                          `నమస్కారం {name} గారు! 🙏\n*${a.title}*\n(${a.booth_no || 'All Booths'})\n${a.message}`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-[11px] font-bold cursor-pointer shadow-xs"
                      title="Share Alert to All Members"
                    >
                      <Users className="w-3.5 h-3.5" />
                      All Members
                    </button>
                    <button
                      type="button"
                      onClick={() => openWhatsApp('', `*${a.title}*\n(${a.booth_no || 'All Booths'})\n${a.message}`)}
                      className="p-1.5 rounded-lg text-[#128C7E] hover:bg-emerald-50 cursor-pointer"
                      title="Share on WhatsApp"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    {isAdmin && !a.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAlert(a.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete Alert"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* EMERGENCY HELPLINES SUBPAGE */}
      {selectedCategory === 'helplines' && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200">
              <Ambulance className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                Emergency &amp; Health Helplines
              </h3>
              <p className="text-xs text-slate-500">Tap any number to call immediately</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {HEALTH_HELPLINES.map((h) => {
              const Icon = h.icon;
              return (
                <a
                  key={h.title}
                  href={`tel:${h.phone}`}
                  className="p-4 rounded-2xl border border-slate-200 hover:border-[#FFD100] hover:bg-amber-50/40 transition flex items-start gap-3"
                >
                  <span className={`p-2.5 rounded-xl border shrink-0 ${h.badge}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-sm">{h.title}</div>
                    <div className="text-xs text-slate-500">{h.subtitle}</div>
                    <div className="text-sm font-extrabold text-slate-900 font-mono mt-1">
                      {h.phone}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* HEALTH SERVICES SUBPAGE */}
      {selectedCategory === 'health' && (
        <div className="space-y-4">
          {/* Medical Health Service Dashboard */}
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Ward 24 Medical Camp Overview
                </p>
                <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                  Medical Health Service Dashboard
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-extrabold">
                {campCompletionPct}% Completed
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase text-slate-500">
                  Total Members
                </p>
                <p className="text-lg sm:text-2xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  {totalWardMembers || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEnrolledFilter('all');
                  setHealthSection('enrolled');
                }}
                className="p-3.5 rounded-2xl bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200 text-center cursor-pointer transition"
              >
                <p className="text-[10px] sm:text-[11px] font-bold uppercase text-amber-800">
                  Camp Enrolled
                </p>
                <p className="text-lg sm:text-2xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  {healthRequests.length}
                </p>
                <p className="text-[10px] font-semibold text-amber-700 mt-0.5">Tap to view</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEnrolledFilter('completed');
                  setHealthSection('enrolled');
                }}
                className="p-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100/70 border border-emerald-200 text-center cursor-pointer transition"
              >
                <p className="text-[10px] sm:text-[11px] font-bold uppercase text-emerald-700">
                  Camp Completed
                </p>
                <p className="text-lg sm:text-2xl font-extrabold text-emerald-800 mt-0.5 tabular-nums">
                  {completedHealthCount}
                </p>
                <p className="text-[10px] font-semibold text-emerald-700 mt-0.5">Tap to view</p>
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                <span>Medical Camp Progress</span>
                <span>{completedHealthCount} of {healthRequests.length} members completed</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-[#138808] rounded-full transition-all"
                  style={{ width: `${campCompletionPct}%` }}
                />
              </div>
            </div>
          </section>

          {/* Health Category Icons Grid below Dashboard */}
          {!healthSection && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              {[
                {
                  id: 'enrolled',
                  label: 'Camp Enrolled',
                  sub: `${healthRequests.length} members`,
                  icon: Activity,
                  iconBg: 'bg-amber-50 text-amber-800 border-amber-200',
                },
                {
                  id: 'checklist',
                  label: 'Voters Checklist',
                  sub: 'Checked / Not Checked',
                  icon: ClipboardCheck,
                  iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                },
                {
                  id: 'whatsapp',
                  label: 'WhatsApp Alert',
                  sub: 'Send camp alert',
                  icon: MessageCircle,
                  iconBg: 'bg-[#25D366]/15 text-[#128C7E] border-[#25D366]/30',
                },
                {
                  id: 'prescriptions',
                  label: 'Voters Prescriptions',
                  sub: 'Medicines & notes',
                  icon: FileText,
                  iconBg: 'bg-sky-50 text-sky-700 border-sky-200',
                },
                {
                  id: 'alerts',
                  label: 'Alerts',
                  sub: `${displayedAlerts.length} active notices`,
                  icon: Bell,
                  iconBg: 'bg-rose-50 text-rose-600 border-rose-200',
                },
              ].map((cat) => {
                const Icon = cat.icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setHealthSection(cat.id)}
                    className="bg-white rounded-3xl border border-slate-200 hover:border-[#FFD100] hover:shadow-md p-4 sm:p-5 flex flex-col items-center text-center gap-2.5 transition cursor-pointer active:scale-[0.98]"
                  >
                    <span className={`w-14 h-14 rounded-2xl border flex items-center justify-center shadow-xs ${cat.iconBg}`}>
                      <Icon className="w-7 h-7" />
                    </span>
                    <div>
                      <div className="font-extrabold text-slate-900 text-xs sm:text-sm">
                        {cat.label}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{cat.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {healthSection && (
            <button
              type="button"
              onClick={() => setHealthSection(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Health Categories
            </button>
          )}

          {/* Camp Enrolled Members Section */}
          {healthSection === 'enrolled' && (
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
                      <Activity className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                        Camp Enrolled Members ({healthRequests.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        All members enrolled in Ward 24 Medical Camp
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200/80 text-xs font-bold">
                  {[
                    { id: 'all', label: `All (${healthRequests.length})` },
                    { id: 'completed', label: `Completed (${completedHealthCount})` },
                    { id: 'pending', label: `Pending (${healthRequests.length - completedHealthCount})` },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEnrolledFilter(opt.id)}
                      className={`py-2 px-2 rounded-xl transition cursor-pointer truncate ${
                        enrolledFilter === opt.id
                          ? 'bg-[#111827] text-[#FFD100] shadow-xs'
                          : 'text-slate-600 hover:bg-white/70'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {healthRequests.filter((r) => {
                  if (enrolledFilter === 'completed') return r.status === 'completed';
                  if (enrolledFilter === 'pending') return r.status !== 'completed';
                  return true;
                }).length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No enrolled members found in this filter.
                  </div>
                ) : (
                  healthRequests
                    .filter((r) => {
                      if (enrolledFilter === 'completed') return r.status === 'completed';
                      if (enrolledFilter === 'pending') return r.status !== 'completed';
                      return true;
                    })
                    .map((r) => {
                      const done = r.status === 'completed';
                      return (
                        <div key={r.id} className="p-3.5 sm:px-5 flex items-center justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                                {r.citizen_name}
                              </span>
                              {r.epic_id && (
                                <span className="font-mono text-[11px] font-semibold text-slate-600 shrink-0">
                                  {r.epic_id}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                              {r.service_type || 'Medical Camp'}
                              {r.phone ? ` · ${r.phone}` : ''}
                            </p>
                            {r.notes && (
                              <p className="text-[11px] text-rose-700 font-semibold mt-0.5">
                                Problem: {r.notes}
                              </p>
                            )}
                            {r.prescription && (
                              <p className="text-[11px] text-sky-800 font-semibold mt-0.5">
                                Rx: {r.prescription}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {r.phone && (
                              <button
                                type="button"
                                onClick={() =>
                                  openWhatsApp(
                                    r.phone,
                                    `Namaskaram ${r.citizen_name}, Bhimavaram Ward 24 Medical Camp reminder. Please visit Ward 24 Sachivalayam with your Voter ID.`
                                  )
                                }
                                className="p-1.5 rounded-lg bg-[#25D366]/15 text-[#128C7E] hover:bg-[#25D366]/25 cursor-pointer"
                                title="Send WhatsApp Alert"
                              >
                                <MessageCircle className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleHealthStatus(r)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                                done
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-emerald-50'
                              }`}
                            >
                              {done ? 'Completed ✓' : 'Mark Complete'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </section>
          )}

          {/* Send Health Camp Alert via WhatsApp */}
          {healthSection === 'whatsapp' && (
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-[#25D366]/15 text-[#128C7E] border border-[#25D366]/30">
              <MessageCircle className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                Send Health Camp Alert on WhatsApp
              </h3>
              <p className="text-xs text-slate-500">
                Send directly to a citizen&rsquo;s number or pick any Ward 24 WhatsApp group
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <input
              type="tel"
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              placeholder="Citizen WhatsApp Phone (optional — leave blank to pick group/contact)"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
            />
            <textarea
              rows={3}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs sm:text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openWhatsApp(waPhone, waMessage)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold text-xs sm:text-sm cursor-pointer shadow-xs transition"
              >
                <MessageCircle className="w-4 h-4" />
                Send to Single / Group
              </button>
              <button
                type="button"
                onClick={() => setShareAlertText(`నమస్కారం {name} గారు! 🙏\n${waMessage}`)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white font-bold text-xs sm:text-sm cursor-pointer shadow-xs transition"
              >
                <Users className="w-4 h-4 text-[#25D366]" />
                Share Alert to All Members
              </button>
            </div>
          </div>
            </section>
          )}

          {/* All Voters Linewise Health Camp Checklist */}
          {healthSection === 'checklist' && (
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                All Voters &mdash; Health Camp Checklist
              </h3>
              <p className="text-xs text-slate-500">
                Select any voter to enter their health problem and check when Medical Camp is completed
              </p>
            </div>

            <input
              type="text"
              value={campQuery}
              onChange={(e) => setCampQuery(e.target.value)}
              placeholder="Search voter by name, EPIC ID, door no, or phone..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
            />

            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200/80 text-xs font-bold">
              {[
                { id: 'all', label: 'All Voters' },
                { id: 'checked', label: 'Checked (Done)' },
                { id: 'unchecked', label: 'Not Checked' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCampCheckFilter(opt.id)}
                  className={`py-2 px-2 rounded-xl transition cursor-pointer truncate ${
                    campCheckFilter === opt.id
                      ? 'bg-[#111827] text-[#FFD100] shadow-xs'
                      : 'text-slate-600 hover:bg-white/70'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {campLoading ? (
              <div className="p-6 text-center text-xs text-slate-400">Loading voters...</div>
            ) : (
              campVoters
                .filter((v) => {
                  const rec = findHealthRecordForVoter(v);
                  const isChecked = rec?.status === 'completed';
                  if (campCheckFilter === 'checked') return isChecked;
                  if (campCheckFilter === 'unchecked') return !isChecked;
                  return true;
                })
                .map((v) => {
                  const rec = findHealthRecordForVoter(v);
                  const parsed = parseHealthRecord(rec);
                  const isChecked = rec?.status === 'completed';
                  return (
                    <div key={v.id} className="p-3.5 sm:px-5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={savingVoterCamp}
                            onChange={(e) => handleVoterCampCheck(v, e.target.checked)}
                            className="mt-1.5 w-5 h-5 rounded border-slate-300 text-emerald-600 cursor-pointer shrink-0"
                            title="Check if completed health camp"
                          />
                          {v.photo_url ? (
                            <img
                              src={assetUrl(v.photo_url)}
                              alt={v.full_name}
                              loading="lazy"
                              onClick={() => openMedicalModal(v)}
                              className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0 cursor-pointer"
                            />
                          ) : (
                            <div
                              onClick={() => openMedicalModal(v)}
                              className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 text-[#16686B] font-extrabold text-sm flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              {(v.full_name || 'V').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div
                            onClick={() => openMedicalModal(v)}
                            className="min-w-0 flex-1 cursor-pointer space-y-0.5"
                          >
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                                {v.full_name}
                              </span>
                              {v.telugu_name && (
                                <span className="text-[11px] text-slate-500 truncate">
                                  ({v.telugu_name})
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                  isChecked
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {isChecked ? 'Checked ✓' : 'Not Checked'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 truncate">
                              {v.age ? `${v.age} yrs` : 'Age —'}
                              {v.gender ? ` · ${v.gender}` : ''}
                              {(v.relation_to_head || v.guardian_name)
                                ? ` · ${v.relation_to_head || v.guardian_name}`
                                : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              <span className="font-mono font-semibold text-[#16686B]">
                                {v.epic_id || `ID-${v.id}`}
                              </span>
                              {v.booth_no ? ` · Booth ${v.booth_no}` : ''}
                              {v.serial_no ? ` · S.No ${v.serial_no}` : ''}
                              {` · Door ${v.door_no || '—'}`}
                              {v.phone ? ` · 📞 ${v.phone}` : ''}
                            </p>
                            {v.street_name && (
                              <p className="text-[10px] text-slate-400 truncate">
                                {v.street_name}
                              </p>
                            )}
                            {rec && (
                              <p className="text-[10px] text-[#16686B] font-semibold">
                                Camp Date: {formatCampDate(parsed.campDate)}
                              </p>
                            )}
                            {parsed.problems && (
                              <p className="text-[11px] text-rose-700 font-semibold mt-0.5">
                                Problem: {parsed.problems}
                              </p>
                            )}
                            {rec?.prescription && (
                              <p className="text-[11px] text-teal-800 font-semibold">
                                Rx: {rec.prescription}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openMedicalModal(v)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-slate-900 text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          Medical Details
                        </button>
                      </div>
                    </div>
                  );
                })
            )}
          </div>

          {campVotersTotal > 50 && (
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>
                Page <strong>{campPage + 1}</strong> of <strong>{Math.ceil(campVotersTotal / 50)}</strong> ({campVotersTotal} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCampPage((p) => Math.max(0, p - 1))}
                  disabled={campPage === 0}
                  className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 font-semibold cursor-pointer"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => setCampPage((p) => p + 1)}
                  disabled={(campPage + 1) * 50 >= campVotersTotal}
                  className="px-3 py-1 rounded bg-[#111827] text-white disabled:opacity-40 font-semibold cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
          )}

          {/* Voters Prescriptions Section */}
          {healthSection === 'prescriptions' && (
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200">
                    <FileText className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                      Voters Prescriptions &amp; Medicines
                    </h3>
                    <p className="text-xs text-slate-500">
                      Search any voter to add or view their prescribed medicines
                    </p>
                  </div>
                </div>
                <input
                  type="text"
                  value={campQuery}
                  onChange={(e) => setCampQuery(e.target.value)}
                  placeholder="Search voter by name, EPIC ID, door no, or phone..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
                />
              </div>

              <div className="divide-y divide-slate-100">
                {campLoading ? (
                  <div className="p-6 text-center text-xs text-slate-400">Loading voters...</div>
                ) : (
                  campVoters.map((v) => {
                    const rec = findHealthRecordForVoter(v);
                    const parsed = parseHealthRecord(rec);
                    const editingRx = rxVoter?.id === v.id;
                    return (
                      <div key={v.id} className="p-3.5 sm:px-5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                              {v.full_name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              <span className="font-mono font-semibold text-slate-700">
                                {v.epic_id || `ID-${v.id}`}
                              </span>
                              {' · '}Door {v.door_no || '—'}
                            </p>
                            {rec && (
                              <p className="text-[10px] text-[#16686B] font-semibold">
                                Camp Date: {formatCampDate(parsed.campDate)}
                              </p>
                            )}
                            {parsed.problems && (
                              <p className="text-[11px] text-rose-700 font-semibold mt-0.5">
                                Problem: {parsed.problems}
                              </p>
                            )}
                            {rec?.prescription && (
                              <p className="text-[11px] text-sky-800 font-semibold mt-0.5">
                                Rx: {rec.prescription}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingRx) {
                                setRxVoter(null);
                              } else {
                                setRxVoter(v);
                                setRxDraft(rec?.prescription || '');
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            {editingRx ? 'Close' : rec?.prescription ? 'Edit Rx' : 'Add Rx'}
                          </button>
                        </div>

                        {editingRx && (
                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <textarea
                              rows={2}
                              value={rxDraft}
                              onChange={(e) => setRxDraft(e.target.value)}
                              placeholder="Enter prescribed medicines, dosage, or doctor advice..."
                              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                            />
                            <button
                              type="button"
                              disabled={savingRx}
                              onClick={() => handleSavePrescription(v)}
                              className="px-4 py-2 rounded-xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0 self-end sm:self-center"
                            >
                              {savingRx ? 'Saving...' : 'Save Rx'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* Health Alerts Section */}
          {healthSection === 'alerts' && (
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
                    <Bell className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                      Ward 24 Health &amp; Camp Alerts
                    </h3>
                    <p className="text-xs text-slate-500">Active notices &amp; WhatsApp sharing</p>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {displayedAlerts.map((a) => (
                  <div key={a.id} className="p-4 sm:px-5 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                        <AlertTriangle className="w-3 h-3" />
                        {a.category || 'Alert'}
                      </span>
                      <h4 className="font-bold text-slate-900 text-sm">{a.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{a.message}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setShareAlertText(
                            `నమస్కారం {name} గారు! 🙏\n*${a.title}*\n(${a.booth_no || 'All Booths'})\n${a.message}`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-[11px] font-bold cursor-pointer shadow-xs"
                        title="Share Alert to All Members"
                      >
                        <Users className="w-3.5 h-3.5" />
                        All Members
                      </button>
                      <button
                        type="button"
                        onClick={() => openWhatsApp('', `*${a.title}*\n(${a.booth_no || 'All Booths'})\n${a.message}`)}
                        className="p-1.5 rounded-lg text-[#128C7E] hover:bg-emerald-50 cursor-pointer"
                        title="Share on WhatsApp"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Full-Screen Voter Medical Camp Page */}
      {selectedVoterForProblem && (
        <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
          {/* Top Full-Screen Navigation Bar */}
          <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shrink-0 shadow-xs">
            <button
              type="button"
              onClick={() => setSelectedVoterForProblem(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs sm:text-sm font-bold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
              Medical Camp Checkup
            </span>
            <span className="px-2.5 py-1 rounded-full bg-teal-50 text-[#16686B] border border-teal-200 text-[11px] font-bold shrink-0">
              {selectedVoterForProblem.epic_id || `ID-${selectedVoterForProblem.id}`}
            </span>
          </div>

          {/* Scrollable Full-Page Content */}
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-6xl mx-auto w-full p-4 sm:p-6 space-y-5 pb-28">
              {/* Teal Citizen Hero Card */}
              <div className="bg-[#16686B] text-white rounded-3xl p-4 sm:p-5 flex items-center gap-4 border-b-4 border-[#FFD100] shadow-sm">
                {selectedVoterForProblem.photo_url ? (
                  <button
                    type="button"
                    onClick={() =>
                      setMedicalPhotoLightbox({
                        src: assetUrl(selectedVoterForProblem.photo_url),
                        title: selectedVoterForProblem.full_name,
                      })
                    }
                    className="shrink-0 cursor-pointer"
                  >
                    <img
                      src={assetUrl(selectedVoterForProblem.photo_url)}
                      alt={selectedVoterForProblem.full_name}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#FFD100] bg-white"
                    />
                  </button>
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#FFD100] text-slate-950 font-extrabold text-xl flex items-center justify-center shrink-0">
                    {(selectedVoterForProblem.full_name || 'V').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="font-extrabold text-base sm:text-xl truncate">
                    {selectedVoterForProblem.full_name}
                  </h3>
                  {selectedVoterForProblem.telugu_name && (
                    <p className="text-xs sm:text-sm text-teal-100 truncate">
                      {selectedVoterForProblem.telugu_name}
                    </p>
                  )}
                  <p className="text-xs text-[#FFD100] font-semibold mt-0.5 truncate">
                    Booth {selectedVoterForProblem.booth_no || '—'} · S.No{' '}
                    {selectedVoterForProblem.serial_no || '—'} · Door{' '}
                    {selectedVoterForProblem.door_no || '—'}
                  </p>
                </div>
              </div>
              {/* Complete Citizen Info Grid */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Age / Gender</span>
                  <span className="font-bold text-slate-900">
                    {selectedVoterForProblem.age || '—'} yrs · {selectedVoterForProblem.gender || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Guardian / Relation</span>
                  <span className="font-bold text-slate-900">
                    {selectedVoterForProblem.relation_to_head || selectedVoterForProblem.guardian_name || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Mobile</span>
                  <span className="font-bold text-slate-900">{selectedVoterForProblem.phone || 'Not added'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Door No</span>
                  <span className="font-bold text-slate-900">{selectedVoterForProblem.door_no || '—'}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block text-[10px] font-bold uppercase">Address / Street</span>
                  <span className="font-bold text-slate-900">
                    {selectedVoterForProblem.street_name || 'Bhimavaram Ward 24'}
                  </span>
                </div>
                {(selectedVoterForProblem.caste || selectedVoterForProblem.note) && (
                  <div className="col-span-2 pt-1 border-t border-slate-200">
                    {selectedVoterForProblem.caste && (
                      <p className="text-[11px] text-slate-700">
                        <strong>Caste:</strong> {selectedVoterForProblem.caste}
                      </p>
                    )}
                    {selectedVoterForProblem.note && (
                      <p className="text-[11px] text-slate-700">
                        <strong>Note:</strong> {selectedVoterForProblem.note}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Previous Medical Camp History */}
              {(() => {
                const history = findAllHealthRecordsForVoter(selectedVoterForProblem);
                if (history.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#16686B]" />
                      Previous Medical Camp Records ({history.length})
                    </h4>
                    <div className="space-y-2">
                      {history.map((h) => {
                        const hp = parseHealthRecord(h);
                        const checkedQs = MEDICAL_QUESTIONS.filter((q) => hp.questions?.[q.key]);
                        return (
                          <div
                            key={h.id}
                            className="rounded-2xl border border-teal-200 bg-teal-50/40 p-3 space-y-1.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#16686B]">
                                Camp Date: {formatCampDate(hp.campDate)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  h.status === 'completed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {h.status === 'completed' ? 'Checked ✓' : 'Pending'}
                              </span>
                            </div>
                            {checkedQs.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {checkedQs.map((q) => (
                                  <span
                                    key={q.key}
                                    className="px-2 py-0.5 rounded-md bg-white border border-teal-200 text-[10px] font-semibold text-slate-700"
                                  >
                                    ✓ {q.label}
                                  </span>
                                ))}
                              </div>
                            )}
                            {hp.problems && (
                              <p className="text-rose-700 font-semibold">Problem: {hp.problems}</p>
                            )}
                            {h.prescription && (
                              <p className="text-sky-800 font-semibold">Rx: {h.prescription}</p>
                            )}
                            {hp.prescriptionUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setMedicalPhotoLightbox({
                                    src: assetUrl(hp.prescriptionUrl),
                                    title: `Prescription (${formatCampDate(hp.campDate)})`,
                                  })
                                }
                                className="inline-block mt-1 cursor-pointer"
                              >
                                <img
                                  src={assetUrl(hp.prescriptionUrl)}
                                  alt="Uploaded Prescription"
                                  className="w-24 h-20 object-cover rounded-xl border border-slate-200 hover:opacity-90"
                                />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Medical Camp Questions & Checkup Form */}
              <div className="space-y-3.5 border-t border-slate-200 pt-4">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-[#16686B]" />
                  Medical Camp Checkup &amp; Questions
                </h4>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Medical Camp Date
                  </label>
                  <input
                    type="date"
                    value={campDateDraft}
                    onChange={(e) => setCampDateDraft(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Medical Screening Questions (Tap all that apply)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MEDICAL_QUESTIONS.map((q) => {
                      const active = Boolean(questionsDraft[q.key]);
                      return (
                        <button
                          key={q.key}
                          type="button"
                          onClick={() =>
                            setQuestionsDraft((prev) => ({ ...prev, [q.key]: !prev[q.key] }))
                          }
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-[#16686B] text-white border-[#16686B] shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${
                              active ? 'bg-[#FFD100] text-slate-950' : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            {active ? '✓' : ''}
                          </span>
                          <span className="truncate">{q.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Health Problems / Symptoms
                  </label>
                  <textarea
                    rows={2}
                    value={problemDraft}
                    onChange={(e) => setProblemDraft(e.target.value)}
                    placeholder="Enter voter's health problems, BP/Sugar reading, or complaints..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Doctor Prescription / Medicines Given
                  </label>
                  <textarea
                    rows={2}
                    value={rxModalDraft}
                    onChange={(e) => setRxModalDraft(e.target.value)}
                    placeholder="Enter prescribed medicines, dosage, or follow-up advice..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Manual Prescription Upload (Photo / Paper)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-[#16686B] text-xs font-bold cursor-pointer transition">
                      <Upload className="w-4 h-4" />
                      {rxImageB64Draft || rxImageUrlDraft ? 'Change Prescription Photo' : 'Upload Prescription Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handlePrescriptionFileChange(e.target.files?.[0])}
                      />
                    </label>
                    {(rxImageB64Draft || rxImageUrlDraft) && (
                      <div className="relative inline-block">
                        <img
                          src={rxImageB64Draft || assetUrl(rxImageUrlDraft)}
                          alt="Prescription Preview"
                          className="w-20 h-16 object-cover rounded-xl border-2 border-[#16686B]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setRxImageB64Draft('');
                            setRxImageUrlDraft('');
                          }}
                          className="absolute -top-1.5 -right-1.5 p-1 rounded-full bg-rose-600 text-white shadow cursor-pointer"
                          title="Remove photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="bg-white border-t border-slate-200 px-4 py-3 shrink-0 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedVoterForProblem(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-bold cursor-pointer"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingVoterCamp}
                  onClick={() => handleSaveMedicalModal('pending')}
                  className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Save Pending
                </button>
                <button
                  type="button"
                  disabled={savingVoterCamp}
                  onClick={() => handleSaveMedicalModal('completed')}
                  className="px-5 py-2.5 rounded-xl bg-[#138808] hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-xs"
                >
                  {savingVoterCamp ? 'Saving...' : 'Save & Check ✓'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Share Alert to All Members Page */}
      {shareAlertText && (
        <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
          <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shrink-0 shadow-xs">
            <button
              type="button"
              onClick={() => setShareAlertText('')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs sm:text-sm font-bold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Alerts
            </button>
            <span className="text-xs sm:text-sm font-extrabold text-[#075E54] truncate">
              Share Alert Message to All Members
            </span>
            <span className="w-12" />
          </div>
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-6xl mx-auto w-full p-4 sm:p-6 pb-24">
              <WhatsAppGreetingManager initialMessage={shareAlertText} />
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Photo Lightbox for Voter / Prescription Photo */}
      {medicalPhotoLightbox && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 flex flex-col"
          onClick={() => setMedicalPhotoLightbox(null)}
        >
          <div
            className="px-4 py-3.5 flex items-center justify-between gap-3 bg-black/80 border-b border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMedicalPhotoLightbox(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <span className="text-xs sm:text-sm font-bold text-white truncate">
              {medicalPhotoLightbox.title}
            </span>
            <button
              type="button"
              onClick={() => setMedicalPhotoLightbox(null)}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
            <img
              src={medicalPhotoLightbox.src}
              alt={medicalPhotoLightbox.title}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
