import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  Bell,
  CheckCircle2,
  FileSpreadsheet,
  HeartPulse,
  Hospital,
  Lock,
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
  const [alerts, setAlerts] = useState([]);
  const [healthRequests, setHealthRequests] = useState([]);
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
  const [savingHealth, setSavingHealth] = useState(false);
  const [healthSuccess, setHealthSuccess] = useState('');

  async function loadServices() {
    setLoading(true);
    try {
      const res = await api.getWardServices();
      setAlerts(res.alerts || []);
      setHealthRequests(res.health_requests || []);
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
      });
      setCitizenName('');
      setEpicId('');
      setPhone('');
      setNotes('');
      setHealthSuccess('Health service request submitted successfully!');
      setTimeout(() => setHealthSuccess(''), 5000);
      await loadServices();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingHealth(false);
    }
  }

  const displayedAlerts = alerts.length > 0 ? alerts : DEFAULT_ALERTS;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-[#111827] text-white rounded-3xl border-b-4 border-[#FFD100] p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#FFD100]">
            Bhimavaram Ward No. 24 &bull; Citizen Services
          </p>
          <h2 className="text-lg sm:text-xl font-extrabold mt-0.5">
            Health Services, Alert Messages &amp; Tools
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Emergency health helplines, medical assistance requests, and live Ward 24 announcements.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-white/10 text-[#FFD100] text-xs font-bold border border-white/15">
          {session?.displayName || (isAdmin ? 'Ward Admin' : 'Volunteer')}
        </span>
      </div>

      {/* 1. Alert Messages Section */}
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

                {isAdmin && !a.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleDeleteAlert(a.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                    title="Delete Alert"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* 2. Health Services & Helplines */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Emergency Helplines */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <HeartPulse className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                Health Services &amp; Emergency Helplines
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
                  className="p-3.5 rounded-2xl border border-slate-200 hover:border-[#FFD100] hover:bg-amber-50/40 transition flex items-start gap-3"
                >
                  <span className={`p-2 rounded-xl border shrink-0 ${h.badge}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-xs sm:text-sm">{h.title}</div>
                    <div className="text-[11px] text-slate-500 truncate">{h.subtitle}</div>
                    <div className="text-xs font-extrabold text-slate-900 font-mono mt-1">
                      {h.phone}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>

        {/* Request Health Assistance */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
              <Stethoscope className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                Request Health Service / Medical Help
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
                Recent Health Requests ({healthRequests.length})
              </p>
              <div className="max-h-36 overflow-y-auto space-y-1.5">
                {healthRequests.slice(0, 5).map((r) => (
                  <div key={r.id} className="text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900">{r.citizen_name}</span>
                      {r.epic_id && <span className="ml-1.5 font-mono text-[11px] text-slate-500">({r.epic_id})</span>}
                      <div className="text-[11px] text-slate-600">{r.service_type}</div>
                    </div>
                    {r.phone && <span className="text-[11px] font-mono text-slate-500">{r.phone}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. Portal Tools & Admin Shortcuts */}
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
        <h3 className="font-extrabold text-slate-900 text-sm">Portal Tools &amp; Account</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => onOpenScanner?.('face')}
            className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200 text-slate-900 cursor-pointer"
          >
            <ScanFace className="w-4 h-4 text-slate-800" />
            Face Scan
          </button>
          <button
            type="button"
            onClick={() => onOpenScanner?.('qr')}
            className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200 text-slate-900 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-slate-800" />
            QR Scanner
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => onNavigateTab?.('admin')}
                className="flex items-center gap-2 p-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-slate-900 cursor-pointer"
              >
                <Shield className="w-4 h-4 text-slate-900" />
                Admin Panel
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab?.('import')}
                className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200 text-slate-900 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                Import / Export
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onLock}
            className="col-span-2 sm:col-span-4 flex items-center justify-center gap-2 p-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Lock Portal / Switch Account
          </button>
        </div>
      </section>
    </div>
  );
}
