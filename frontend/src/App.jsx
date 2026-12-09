import { useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  Landmark,
  Lock,
  MapPin,
  QrCode,
  ScanFace,
  ShieldCheck,
  Users,
  Vote,
} from 'lucide-react';
import { api } from './api';
import FaceScanView from './components/FaceScanView';
import QrScannerView from './components/QrScannerView';
import DirectoryView from './components/DirectoryView';
import HouseholdsView from './components/HouseholdsView';
import ImportExportView from './components/ImportExportView';
import PasscodeGate from './components/PasscodeGate';
import VerifiedCitizenPage from './components/VerifiedCitizenPage';

const TABS = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'scan', label: 'Live Face Scan', icon: ScanFace },
  { id: 'qr', label: 'QR Scanner', icon: QrCode },
  { id: 'directory', label: 'Electoral & Ward Roll', icon: Users },
  { id: 'households', label: 'Households', icon: Home },
  { id: 'import', label: 'Import / Export', icon: FileSpreadsheet },
];

export default function App() {
  const [unlocked, setUnlocked] = useState(() => Boolean(sessionStorage.getItem('ward24_auth')));
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [scanLogs, setScanLogs] = useState([]);
  const [selectedResidentId, setSelectedResidentId] = useState(null);
  const [verifiedData, setVerifiedData] = useState(null);
  const [quickSearch, setQuickSearch] = useState('');

  function handleQuickSearchSubmit(e) {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    setVerifiedData(null);
    setActiveTab('directory');
  }

  function selectTab(id) {
    setVerifiedData(null);
    setActiveTab(id);
  }

  async function openVerifiedById(id) {
    try {
      const resident = await api.getResident(id);
      setVerifiedData({ resident, method: 'Household Member Record', confidence: null });
    } catch (err) {
      console.error(err);
    }
  }

  function handleUnlock(token) {
    sessionStorage.setItem('ward24_auth', token || '1');
    setActiveTab('overview');
    setUnlocked(true);
  }

  function handleLock() {
    sessionStorage.removeItem('ward24_auth');
    setUnlocked(false);
  }

  async function refreshDashboard() {
    try {
      const [s, logs] = await Promise.all([api.getStats(), api.getScanLogs(10)]);
      setStats(s);
      setScanLogs(logs.items || []);
    } catch (err) {
      console.error(err);
    }
  }

  useEffect(() => {
    if (unlocked) {
      refreshDashboard();
    }
  }, [unlocked]);

  if (!unlocked) {
    return <PasscodeGate onUnlock={handleUnlock} />;
  }

  function openResidentInDirectory(id) {
    setSelectedResidentId(id);
    setActiveTab('directory');
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Sleek TDP Gold Top Accent */}
      <div className="h-1 w-full bg-gradient-to-r from-[#FFD100] via-amber-400 to-[#FFD100] print:hidden" />

      {/* Subtle Top Utility Bar */}
      <div className="bg-slate-900 text-slate-200 text-[11px] py-1.5 px-3 sm:px-6 print:hidden">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium tracking-wide truncate">
            <span className="hidden sm:inline text-[#FFD100] font-bold">తెలుగుదేశం పార్టీ</span>
            <span className="hidden sm:inline text-slate-600">|</span>
            <span className="truncate">Bhimavaram Municipality &bull; Ward No. 24</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="sm:hidden">Live</span>
              <span className="hidden sm:inline">Connected &bull; Ward 24</span>
            </span>
          </div>
        </div>
      </div>

      {/* Modern Sticky Header */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 print:hidden">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-[#FFD100] to-amber-400 text-slate-950 border border-amber-500/50 flex items-center justify-center shadow-sm shrink-0">
              <Landmark className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-amber-700 truncate">
                భీమవరం పురపాలక సంఘం &mdash; వార్డు 24
              </p>
              <h1 className="text-sm sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                Bhimavaram Ward No. 24 Portal
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => selectTab('import')}
              className={`md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                activeTab === 'import'
                  ? 'bg-slate-900 text-[#FFD100] border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
              title="Import / Export"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 text-xs font-semibold cursor-pointer transition shadow-2xs"
              title="Lock Portal"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>

        {/* Desktop Pill Navigation */}
        <div className="hidden md:block border-t border-slate-100 bg-slate-50/70">
          <nav className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-1.5">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => selectTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-[#FFD100] shadow-xs'
                      : 'text-slate-600 hover:bg-amber-100/70 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Subtle Notice Strip */}
      <div className="bg-amber-50/90 border-b border-amber-200/80 px-3 sm:px-6 py-1.5 text-[11px] sm:text-xs text-amber-950 print:hidden">
        <div className="max-w-7xl mx-auto flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-[#FFD100] text-slate-950 font-extrabold text-[10px] uppercase tracking-wider shrink-0">
            Ward 24
          </span>
          <p className="truncate font-medium">
            Booths {stats?.booths?.map((b) => b.booth_no).join(' & ') || '24/2 & 24/3'} &mdash;{' '}
            <strong>{stats?.total_residents ?? 1766}</strong> citizens &amp;{' '}
            <strong>{stats?.total_households ?? 0}</strong> households loaded.
          </p>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
        {verifiedData ? (
          <VerifiedCitizenPage
            resident={verifiedData.resident}
            method={verifiedData.method}
            confidence={verifiedData.confidence}
            onBack={() => setVerifiedData(null)}
            onSelectFamilyMember={openVerifiedById}
          />
        ) : (
          <>
            {activeTab === 'scan' && (
              <FaceScanView
                onOpenResident={openResidentInDirectory}
                onDataChanged={refreshDashboard}
                onVerified={setVerifiedData}
              />
            )}

            {activeTab === 'qr' && (
              <QrScannerView
                onOpenResident={openResidentInDirectory}
                onVerified={setVerifiedData}
              />
            )}

        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Hero Command Banner */}
            <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white p-5 sm:p-7 border border-amber-400/40 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFD100] text-slate-950 text-[11px] font-extrabold uppercase tracking-wider">
                  TDP Ward No. 24 &bull; Digital Portal
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  భీమవరం వార్డు 24 &mdash; సిటిజన్ &amp; ఓటర్ పోర్టల్
                </h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  Instant Citizen Search, QR &amp; EPIC Verification, Biometric Face Match &amp; e-EPIC Card Printing
                </p>

                <form onSubmit={handleQuickSearchSubmit} className="pt-2 flex gap-2 max-w-md">
                  <input
                    type="text"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    placeholder="Quick search Name, EPIC ID, or Door No..."
                    className="flex-1 rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#FFD100] hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold cursor-pointer transition shrink-0"
                  >
                    Search
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-3 lg:flex items-center gap-2.5 shrink-0">
                <button
                  onClick={() => selectTab('scan')}
                  className="inline-flex flex-col sm:flex-row items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#FFD100] hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold transition cursor-pointer shadow-sm"
                >
                  <ScanFace className="w-4 h-4 shrink-0" />
                  <span>Face Scan</span>
                </button>
                <button
                  onClick={() => selectTab('qr')}
                  className="inline-flex flex-col sm:flex-row items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs sm:text-sm font-bold transition cursor-pointer"
                >
                  <QrCode className="w-4 h-4 shrink-0 text-[#FFD100]" />
                  <span>QR Scan</span>
                </button>
                <button
                  onClick={() => selectTab('directory')}
                  className="inline-flex flex-col sm:flex-row items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs sm:text-sm font-bold transition cursor-pointer"
                >
                  <Users className="w-4 h-4 shrink-0 text-[#FFD100]" />
                  <span>Voters</span>
                </button>
              </div>
            </div>

            {/* Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                title="Total Citizens / Voters"
                value={stats?.total_residents ?? '—'}
                icon={Users}
                accent="border-t-4 border-t-[#FFD100]"
                iconBg="bg-amber-100 text-amber-900"
              />
              <StatCard
                title="Biometric Face IDs"
                value={stats?.enrolled_faces ?? '—'}
                icon={ShieldCheck}
                accent="border-t-4 border-t-emerald-500"
                iconBg="bg-emerald-50 text-emerald-700"
              />
              <StatCard
                title="Registered Households"
                value={stats?.total_households ?? '—'}
                icon={Home}
                accent="border-t-4 border-t-slate-900"
                iconBg="bg-slate-100 text-slate-900"
              />
              <StatCard
                title="EPIC Cards Linked"
                value={stats?.voters_linked ?? '—'}
                icon={Vote}
                accent="border-t-4 border-t-amber-500"
                iconBg="bg-amber-50 text-amber-800"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Polling & Street Breakdown */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-900 text-white border-b-2 border-[#FFD100] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#FFD100]" />
                  <h3 className="font-bold text-xs sm:text-sm uppercase tracking-wider">
                    Ward 24 Polling Booths &amp; Localities
                  </h3>
                </div>
                <div className="p-5">
                  {stats?.booths?.length ? (
                    <div className="space-y-3 mb-5">
                      {stats.booths.map((b) => {
                        const pct = stats.total_residents
                          ? Math.round((b.count / stats.total_residents) * 100)
                          : 0;
                        return (
                          <div
                            key={b.booth_no}
                            className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-2"
                          >
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-bold text-slate-900">
                                Polling Station {b.booth_no}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-[#FFD100] text-xs font-bold">
                                {b.count} voters ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-amber-100 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#FFD100] to-amber-500 rounded-full"
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  {stats?.streets?.length ? (
                    <div className="space-y-2">
                      {stats.streets.map((st) => (
                        <div key={st.name} className="flex items-center justify-between text-sm">
                          <span className="text-slate-700 font-medium flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-amber-600" />
                            {st.name}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                            {st.count} records
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No locality data available.</p>
                  )}
                </div>
              </div>

              {/* Recent Face Scan Logs */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-900 text-white border-b-2 border-[#FFD100] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#FFD100]" />
                  <h3 className="font-bold text-xs sm:text-sm uppercase tracking-wider">
                    Recent Verification Logs
                  </h3>
                </div>
                <div className="p-5">
                  {scanLogs.length ? (
                    <div className="divide-y divide-slate-100">
                      {scanLogs.map((log) => (
                        <div
                          key={log.id}
                          className="py-2.5 flex items-center justify-between text-xs"
                        >
                          <div>
                            {log.matched_resident ? (
                              <button
                                onClick={() => openResidentInDirectory(log.matched_resident.id)}
                                className="font-bold text-slate-900 hover:underline cursor-pointer"
                              >
                                {log.matched_resident.full_name}
                              </button>
                            ) : (
                              <span className="text-slate-500">
                                {log.status === 'no_face' ? 'No face in frame' : 'Unmatched face'}
                              </span>
                            )}
                            <span className="text-slate-400 ml-2">({log.scan_type})</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              log.status === 'matched'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {log.status === 'matched' ? `${log.confidence}% Match` : log.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No verification scans recorded yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'directory' && (
          <DirectoryView
            selectedResidentId={selectedResidentId}
            initialQuery={quickSearch}
            onClearSelected={() => setSelectedResidentId(null)}
            onDataChanged={refreshDashboard}
          />
        )}

        {activeTab === 'households' && (
          <HouseholdsView
            onOpenResident={openResidentInDirectory}
            onDataChanged={refreshDashboard}
          />
        )}

        {activeTab === 'import' && (
          <ImportExportView onDataChanged={refreshDashboard} />
        )}
          </>
        )}
      </main>

      {/* Footer (Desktop) */}
      <footer className="hidden md:block bg-[#111827] text-slate-300 text-xs py-4 px-4 sm:px-6 border-t-4 border-[#FFD100] print:hidden">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <p>
            &copy; 2026 Bhimavaram Municipality &mdash; Ward No. 24, West Godavari District, Andhra Pradesh.
          </p>
          <p className="text-[#FFD100] font-semibold">
            Telugu Desam Party &bull; Citizen &amp; Electoral Portal
          </p>
        </div>
      </footer>

      {/* Mobile Frosted-Glass Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md text-slate-700 border-t border-slate-200 grid grid-cols-5 px-1 py-1 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] print:hidden">
        {[
          { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'scan', label: 'Face', icon: ScanFace },
          { id: 'qr', label: 'QR', icon: QrCode },
          { id: 'directory', label: 'Voters', icon: Users },
          { id: 'households', label: 'Houses', icon: Home },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => selectTab(tab.id)}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-bold transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-[#FFD100]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, accent, iconBg }) {
  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition p-4 sm:p-5 flex items-center justify-between ${accent}`}>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</p>
        <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{value}</p>
      </div>
      <div className={`p-2.5 sm:p-3 rounded-xl ${iconBg}`}>
        <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
      </div>
    </div>
  );
}
