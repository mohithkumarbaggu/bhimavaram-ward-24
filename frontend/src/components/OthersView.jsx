import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  ArrowLeft,
  Bell,
  CheckCircle2,
  FileSpreadsheet,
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
} from 'lucide-react';
import { api } from '../api';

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
    const nextStatus = reqItem.status === 'completed' ? 'pending' : 'completed';
    try {
      await api.updateHealthRequestStatus(reqItem.id, nextStatus);
      setHealthRequests((prev) =>
        prev.map((item) => (item.id === reqItem.id ? { ...item, status: nextStatus } : item))
      );
    } catch (err) {
      alert(err.message);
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

                  <div className="flex items-center gap-1 shrink-0">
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
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-center">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase text-amber-800">
                  Camp Enrolled
                </p>
                <p className="text-lg sm:text-2xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  {healthRequests.length}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase text-emerald-700">
                  Camp Completed
                </p>
                <p className="text-lg sm:text-2xl font-extrabold text-emerald-800 mt-0.5 tabular-nums">
                  {completedHealthCount}
                </p>
              </div>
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

          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Stethoscope className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                Health Services &amp; Medical Help Request
              </h3>
              <p className="text-xs text-slate-500">Log a citizen request for Ward 24 medical team</p>
            </div>
          </div>

          {healthSuccess && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {healthSuccess}
            </div>
          )}

          <form onSubmit={handleHealthSubmit} className="space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={citizenName}
                onChange={(e) => setCitizenName(e.target.value)}
                placeholder="Citizen Full Name *"
                className="rounded-xl border border-slate-300 px-3.5 py-2"
              />
              <input
                value={epicId}
                onChange={(e) => setEpicId(e.target.value)}
                placeholder="Voter ID (optional)"
                className="rounded-xl border border-slate-300 px-3.5 py-2 font-mono uppercase"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone Number"
                className="rounded-xl border border-slate-300 px-3.5 py-2"
              />
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="Medical Camp / Checkup">Medical Camp / Checkup</option>
                <option value="Aarogyasri / NTR Vaidya Seva">Aarogyasri / NTR Vaidya Seva</option>
                <option value="Medicine / Dialysis Support">Medicine / Dialysis Support</option>
                <option value="Ambulance / Hospital Referral">Ambulance / Hospital Referral</option>
                <option value="Senior Citizen Home Visit">Senior Citizen Home Visit</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Health issue or assistance details..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
            />
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={campCompleted}
                onChange={(e) => setCampCompleted(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              Mark as Medical Camp Completed
            </label>
            <button
              type="submit"
              disabled={savingHealth}
              className="w-full py-2.5 rounded-xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer transition"
            >
              {savingHealth ? 'Submitting...' : 'Submit Health Request'}
            </button>
          </form>

          {healthRequests.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Activity className="w-3.5 h-3.5" />
                Medical Camp &amp; Health Members ({healthRequests.length})
              </p>
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {healthRequests.map((r) => {
                  const done = r.status === 'completed';
                  return (
                    <div key={r.id} className="text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900">{r.citizen_name}</span>
                        {r.epic_id && <span className="ml-1.5 font-mono text-[11px] text-slate-500">({r.epic_id})</span>}
                        <div className="text-[11px] text-slate-600 truncate">
                          {r.service_type}{r.phone ? ` · ${r.phone}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {r.phone && (
                          <button
                            type="button"
                            onClick={() =>
                              openWhatsApp(
                                r.phone,
                                `Namaskaram ${r.citizen_name}, Bhimavaram Ward 24 Medical Camp reminder for ${r.service_type}. Please visit Ward 24 Sachivalayam with your Voter ID.`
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
                })}
              </div>
            </div>
          )}
        </section>

        {/* Send Health Camp Alert via WhatsApp */}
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
            <button
              type="button"
              onClick={() => openWhatsApp(waPhone, waMessage)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold text-xs sm:text-sm cursor-pointer shadow-xs transition"
            >
              <MessageCircle className="w-4 h-4" />
              Send Health Camp Alert via WhatsApp
            </button>
          </div>
        </section>
        </div>
      )}
    </div>
  );
}
