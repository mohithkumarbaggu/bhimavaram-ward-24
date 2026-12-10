import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Landmark, Loader2, Lock, Shield, UserCheck } from 'lucide-react';
import { api } from '../api';

export default function PasscodeGate({ onUnlock }) {
  const [role, setRole] = useState('admin');
  const [workerName, setWorkerName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!passcode.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.verifyPasscode(passcode.trim(), role, workerName.trim());
      if (res.authenticated) {
        onUnlock({
          token: res.token,
          role: res.role || role,
          displayName: res.display_name || (role === 'admin' ? 'Ward Admin' : 'Ward Volunteer'),
        });
      }
    } catch (err) {
      if (err.message?.includes('(404)')) {
        setError('Backend API not connected (404). Use http://localhost:5173/ for local mode or configure VITE_API_URL.');
      } else {
        setError(err.message || 'Invalid passcode.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Sleek TDP Gold Accent */}
      <div className="h-1.5 w-full bg-[#FFD100]" />

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#FFD100] via-amber-300 to-[#FFD100] text-slate-950 px-6 py-6 text-center border-b border-amber-300">
            <img
              src="/ward24-logo.jpg"
              alt="Mana 24th Ward Logo"
              className="w-20 h-20 mx-auto rounded-full object-cover border-2 border-white shadow-md mb-3 bg-white"
            />
            <p className="text-xs font-extrabold text-slate-900 tracking-wide">
              భీమవరం పురపాలక సంఘం &mdash; వార్డు 24
            </p>
            <h1 className="text-lg font-extrabold tracking-tight mt-0.5">
              WARD 24 PORTAL LOGIN
            </h1>
            <p className="text-xs text-slate-800 font-medium mt-1">
              Select Ward Admin or Worker / Volunteer access
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Role Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setRole('admin');
                  setError('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  role === 'admin'
                    ? 'bg-slate-900 text-[#FFD100] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Ward Admin
              </button>
              <button
                type="button"
                onClick={() => {
                  setRole('volunteer');
                  setError('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  role === 'volunteer'
                    ? 'bg-slate-900 text-[#FFD100] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Worker / Volunteer
              </button>
            </div>

            {role === 'volunteer' && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Volunteer / Worker Name
                </label>
                <input
                  type="text"
                  value={workerName}
                  onChange={(e) => setWorkerName(e.target.value)}
                  placeholder="Enter your name (optional)"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                {role === 'admin' ? 'Ward Admin Passcode' : 'Volunteer Passcode'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showCode ? 'text' : 'password'}
                  inputMode="numeric"
                  autoFocus
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter passcode"
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
                />
                <button
                  type="button"
                  onClick={() => setShowCode(!showCode)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  tabIndex={-1}
                >
                  {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !passcode.trim()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#111827] hover:bg-black disabled:opacity-40 text-[#FFD100] text-sm font-bold transition cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4 text-[#FFD100]" />
              )}
              {role === 'admin' ? 'Unlock as Ward Admin' : 'Unlock as Volunteer'}
            </button>

            <p className="text-[11px] text-center text-slate-400 pt-1">
              {role === 'admin'
                ? 'Full Ward 24 Admin access (Add, Edit, Delete, Import/Export)'
                : 'Field Volunteer access (Search, Face/QR Scan, Aadhaar Upload)'}
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
