import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { api } from '../api';
import WhatsAppGreetingManager from './WhatsAppGreetingManager';

export default function AdminPanelView() {
  const [subTab, setSubTab] = useState('workers');
  const [workers, setWorkers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    booth_no: '24/2',
    passcode: '',
  });
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    setLoading(true);
    setErrorMsg('');
    try {
      const [wRes, lRes] = await Promise.all([api.listWorkers(), api.listAdminLogs(120)]);
      setWorkers(wRes.items || []);
      setLogs(lRes.items || []);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleAddWorker(e) {
    e.preventDefault();
    if (!form.full_name.trim() || form.passcode.trim().length < 4) {
      setErrorMsg('Enter worker name and at least a 4-character passcode.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await api.createWorker(form);
      setForm({ full_name: '', phone: '', booth_no: '24/2', passcode: '' });
      await loadAll();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(w) {
    try {
      await api.updateWorker(w.id, { is_active: !w.is_active });
      await loadAll();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleDeleteWorker(w) {
    if (!confirm(`Remove volunteer worker "${w.full_name}"?`)) return;
    try {
      await api.deleteWorker(w.id);
      await loadAll();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Sub-tab Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#FFD100] text-slate-950">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900 text-sm sm:text-base">
              Ward Admin &mdash; Workers &amp; Activity Logs
            </h2>
            <p className="text-xs text-slate-500">
              Only Ward Admin can view/manage volunteer accounts and inspect activity logs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubTab('workers')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
              subTab === 'workers'
                ? 'bg-slate-900 text-[#FFD100]'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            Workers ({workers.length})
          </button>
          <button
            onClick={() => setSubTab('logs')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
              subTab === 'logs'
                ? 'bg-slate-900 text-[#FFD100]'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Activity className="w-4 h-4" />
            Log Details ({logs.length})
          </button>
          <button
            onClick={() => setSubTab('greetings')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
              subTab === 'greetings'
                ? 'bg-[#128C7E] text-white shadow-xs'
                : 'bg-emerald-50 text-[#075E54] border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            Bulk Greetings
          </button>
          <button
            onClick={loadAll}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {subTab === 'workers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Add Volunteer Worker Form */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 h-fit">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-600" />
              Add Volunteer Worker
            </h3>
            <form onSubmit={handleAddWorker} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Worker Full Name *
                </label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="e.g. Ravi Kumar"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Phone Number
                </label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="e.g. 9848012345"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Assigned Booth
                </label>
                <select
                  value={form.booth_no}
                  onChange={(e) => setForm({ ...form, booth_no: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="24/1">Booth 24/1</option>
                  <option value="24/2">Booth 24/2</option>
                  <option value="24/3">Booth 24/3</option>
                  <option value="All">All Ward 24 Booths</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Login Passcode (min 4 chars) *
                </label>
                <input
                  required
                  minLength={4}
                  value={form.passcode}
                  onChange={(e) => setForm({ ...form, passcode: e.target.value })}
                  placeholder="e.g. 3344"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer transition"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Create Worker Account
              </button>
            </form>
          </div>

          {/* Workers List */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                Registered Volunteer Workers
              </h3>
              <span className="text-xs text-slate-500">
                Shared fallback passcode: <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono">1124</code>
              </span>
            </div>

            {loading ? (
              <div className="p-10 text-center text-slate-400 text-sm">Loading workers...</div>
            ) : workers.length === 0 ? (
              <div className="p-10 text-center text-slate-400 text-sm">
                No individual workers added yet. Add your first volunteer worker on the left.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {workers.map((w) => (
                  <div
                    key={w.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">{w.full_name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            w.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {w.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Booth {w.booth_no} {w.phone ? `· ${w.phone}` : ''}
                        {w.last_login_at
                          ? ` · Last login: ${new Date(w.last_login_at).toLocaleString()}`
                          : ' · Never logged in'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleActive(w)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          w.is_active
                            ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {w.is_active ? (
                          <>
                            <UserX className="w-3.5 h-3.5" /> Disable
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" /> Enable
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => handleDeleteWorker(w)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete worker"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'logs' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900">
              Worker Login &amp; Activity Logs
            </h3>
            <span className="text-xs text-slate-500">Latest {logs.length} events</span>
          </div>

          {loading ? (
            <div className="p-10 text-center text-slate-400 text-sm">Loading logs...</div>
          ) : logs.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-sm">No activity logs yet.</div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs sm:text-sm">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900">{l.actor_name}</span>
                      <span
                        className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          l.actor_role === 'admin'
                            ? 'bg-[#FFD100] text-slate-950'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {l.actor_role}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-slate-500">{l.action}</span>
                      {l.details && <p className="text-xs text-slate-600 mt-0.5">{l.details}</p>}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {l.created_at ? new Date(l.created_at).toLocaleString() : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'greetings' && <WhatsAppGreetingManager />}
    </div>
  );
}

