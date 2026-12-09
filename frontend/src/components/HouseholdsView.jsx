import { useEffect, useState } from 'react';
import { Home, Plus, Search, Users, X } from 'lucide-react';
import { api } from '../api';

export default function HouseholdsView({ onOpenResident, onDataChanged }) {
  const [households, setHouseholds] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    door_no: '',
    street_name: '',
    ration_card_no: '',
    ration_card_type: 'Rice Card',
    welfare_schemes: '',
    notes: '',
  });

  async function load() {
    setLoading(true);
    try {
      const res = await api.listHouseholds(q, 30);
      setHouseholds(res.items || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [q]);

  async function handleCreate(e) {
    e.preventDefault();
    try {
      await api.createHousehold({
        ...form,
        ward_no: '24',
        welfare_schemes: form.welfare_schemes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setShowAdd(false);
      setForm({
        door_no: '',
        street_name: '',
        ration_card_no: '',
        ration_card_type: 'Rice Card',
        welfare_schemes: '',
        notes: '',
      });
      await load();
      onDataChanged?.();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-lg border border-slate-300 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search households by door no, street, code, or ration card..."
            className="w-full pl-10 pr-4 py-2 rounded border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#111827]"
          />
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#111827] hover:bg-[#000000] text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Household
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400 text-sm">
          Loading households...
        </div>
      ) : households.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400 text-sm">
          No households found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {households.map((hh) => (
            <div
              key={hh.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                      <Home className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900">Door No. {hh.door_no}</h3>
                      <p className="text-xs text-slate-500">{hh.street_name || hh.locality}</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs px-2 py-1 rounded-md bg-slate-100 text-slate-600">
                    {hh.household_code}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {hh.ration_card_type && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                      {hh.ration_card_type}
                      {hh.ration_card_no ? ` · ${hh.ration_card_no}` : ''}
                    </span>
                  )}
                  {(hh.welfare_schemes || []).map((s) => (
                    <span
                      key={s}
                      className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-medium"
                    >
                      {s}
                    </span>
                  ))}
                </div>

                {hh.notes && (
                  <p className="mt-2.5 text-xs text-slate-500 italic">{hh.notes}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Members ({hh.members?.length || 0})
                </p>
                {hh.members?.length > 0 ? (
                  <div className="space-y-1.5">
                    {hh.members.map((m) => (
                      <div
                        key={m.id}
                        onClick={() => onOpenResident?.(m.id)}
                        className="px-3 py-2 rounded-lg bg-slate-50 hover:bg-indigo-50/60 flex items-center justify-between text-xs cursor-pointer transition"
                      >
                        <div>
                          <span className="font-semibold text-slate-800">{m.full_name}</span>
                          <span className="text-slate-500 ml-1.5">
                            ({m.relation_to_head}, {m.age || '—'} yrs)
                          </span>
                        </div>
                        <span className="font-mono text-slate-500">{m.epic_id || m.phone || '—'}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No residents linked yet.</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-xl border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Add Household — Ward 24</h3>
              <button
                onClick={() => setShowAdd(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Door No. *</label>
                <input
                  required
                  value={form.door_no}
                  onChange={(e) => setForm({ ...form, door_no: e.target.value })}
                  placeholder="e.g. 24-5-12"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Street Name</label>
                <input
                  value={form.street_name}
                  onChange={(e) => setForm({ ...form, street_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ration Card Type</label>
                  <select
                    value={form.ration_card_type}
                    onChange={(e) => setForm({ ...form, ration_card_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="Rice Card">Rice Card</option>
                    <option value="Antyodaya">Antyodaya</option>
                    <option value="None">None</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ration Card No.</label>
                  <input
                    value={form.ration_card_no}
                    onChange={(e) => setForm({ ...form, ration_card_no: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Welfare Schemes (comma separated)
                </label>
                <input
                  value={form.welfare_schemes}
                  onChange={(e) => setForm({ ...form, welfare_schemes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

