import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Landmark, Loader2, Lock } from 'lucide-react';
import { api } from '../api';

export default function PasscodeGate({ onUnlock }) {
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
      const res = await api.verifyPasscode(passcode.trim());
      if (res.authenticated) {
        onUnlock(res.token);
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
    <div className="min-h-screen flex flex-col bg-[#FFFDF2]">
      {/* TDP Yellow & Black Accent */}
      <div className="h-2 w-full grid grid-cols-3">
        <div className="bg-[#FFD100]" />
        <div className="bg-[#111827]" />
        <div className="bg-[#FFD100]" />
      </div>

      {/* Utility Strip */}
      <div className="bg-[#111827] text-[#FFD100] text-[11px] py-1.5 px-4 text-center font-bold tracking-wide">
        తెలుగుదేశం పార్టీ &bull; BHIMAVARAM MUNICIPALITY (WARD NO. 24)
      </div>

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-xl border-2 border-[#111827] shadow-lg overflow-hidden">
          <div className="bg-[#FFD100] text-[#111827] px-6 py-5 text-center border-b-4 border-[#111827]">
            <div className="w-12 h-12 mx-auto rounded-lg bg-[#111827] text-[#FFD100] border-2 border-white flex items-center justify-center mb-3">
              <Landmark className="w-6 h-6" />
            </div>
            <p className="text-xs font-extrabold text-[#111827] tracking-wide">
              భీమవరం పురపాలక సంఘం &mdash; వార్డు 24
            </p>
            <h1 className="text-lg font-extrabold tracking-tight mt-0.5">
              AUTHORIZED ACCESS ONLY
            </h1>
            <p className="text-xs text-slate-800 font-medium mt-1">
              Enter Ward 24 Portal Passcode to continue
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Portal Passcode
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
              Unlock Ward 24 Portal
            </button>

            <p className="text-[11px] text-center text-slate-400 pt-1">
              100% Offline Local Portal &bull; Citizen Privacy Protected
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}

