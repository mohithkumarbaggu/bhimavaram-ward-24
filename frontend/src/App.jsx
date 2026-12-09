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
    <div className="min-h-screen flex flex-col bg-[#FFFDF2]">
      {/* TDP Yellow & Black Top Accent */}
      <div className="h-2 w-full grid grid-cols-3 print:hidden">
        <div className="bg-[#FFD100]" />
        <div className="bg-[#111827]" />
        <div className="bg-[#FFD100]" />
      </div>

      {/* Utility Bar */}
      <div className="bg-[#111827] text-yellow-100 text-[11px] py-1.5 px-3 sm:px-6 border-b border-yellow-500/40 print:hidden">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold tracking-wide truncate">
            <span className="hidden sm:inline text-[#FFD100]">తెలుగుదేశం పార్టీ</span>
            <span className="hidden sm:inline text-slate-500">|</span>
            <span className="uppercase truncate">Bhimavaram Municipality &bull; Ward No. 24</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-[#FFD100] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFD100]" />
              <span className="sm:hidden">Live</span>
              <span className="hidden sm:inline">Ward 24 Portal Active</span>
            </span>
          </div>
        </div>
      </div>

      {/* Official Header */}
      <header className="bg-white border-b-2 border-[#111827] shadow-2xs sticky top-0 z-30 print:hidden">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-[#FFD100] text-[#111827] border-2 border-[#111827] flex items-center justify-center shadow-xs shrink-0">
              <Landmark className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-extrabold text-[#B45309] truncate">
                భీమవరం పురపాలక సంఘం &mdash; వార్డు 24 (తెలుగుదేశం)
              </p>
              <h1 className="text-sm sm:text-xl font-extrabold text-[#111827] tracking-tight truncate">
                BHIMAVARAM &mdash; WARD NO. 24
              </h1>
              <p className="hidden sm:block text-xs text-slate-600">
                Citizen Information, Electoral Roll &amp; Biometric / QR Verification System
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => selectTab('import')}
              className={`md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded border text-[11px] font-semibold cursor-pointer ${
                activeTab === 'import'
                  ? 'bg-[#111827] text-[#FFD100] border-[#111827]'
                  : 'bg-yellow-50 text-[#111827] border-yellow-400'
              }`}
              title="Import / Export"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              onClick={handleLock}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-slate-50 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 text-slate-700 text-[11px] sm:text-xs font-semibold cursor-pointer"
              title="Lock Portal"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
            <div className="hidden md:block px-3.5 py-2 rounded-md bg-yellow-50 border border-yellow-400 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                Total Enrolled Voters
              </p>
              <p className="text-base font-extrabold text-[#111827]">
                {stats?.total_residents ?? '—'}{' '}
                <span className="text-xs font-semibold text-emerald-700">
                  ({stats?.enrolled_faces ?? 0} Face IDs)
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Desktop TDP Yellow Navigation Bar */}
        <nav className="hidden md:block bg-[#FFD100] text-[#111827] border-t border-yellow-400">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => selectTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-bold transition whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#111827] text-[#FFD100]'
                      : 'text-[#111827] hover:bg-yellow-300/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Notice Strip */}
      <div className="bg-yellow-50 border-b border-yellow-300 px-3 sm:px-6 py-1.5 sm:py-2 text-[11px] sm:text-xs text-slate-900 print:hidden">
        <div className="max-w-7xl mx-auto flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded bg-[#111827] text-[#FFD100] font-bold text-[10px] uppercase tracking-wider shrink-0">
            Notice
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
            {/* Hero Quick-Action Banner */}
            <div className="rounded-xl bg-gradient-to-r from-[#111827] via-[#1F2937] to-[#111827] text-white p-5 sm:p-6 border-2 border-[#FFD100] shadow-md flex flex-col md:flex-row md:items-center md:justify-between gap-5">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFD100] text-[#111827] text-[11px] font-extrabold uppercase tracking-wider">
                  Ward No. 24 Command Center
                </span>
                <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white">
                  భీమవరం వార్డు 24 &mdash; డిజిటల్ సిటిజన్ &amp; ఓటర్ పోర్టల్
                </h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  Instant Biometric Face Verification, QR Scanning, Electoral Roll Search &amp; e-EPIC Card Printing
                </p>
              </div>

              <div className="grid grid-cols-3 md:flex items-center gap-2 shrink-0">
                <button
                  onClick={() => selectTab('scan')}
                  className="inline-flex flex-col sm:flex-row items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#FFD100] hover:bg-yellow-300 text-[#111827] text-xs sm:text-sm font-extrabold transition cursor-pointer shadow-sm"
                >
                  <ScanFace className="w-4 h-4 shrink-0" />
                  <span>Face Scan</span>
                </button>
                <button
                  onClick={() => selectTab('qr')}
                  className="inline-flex flex-col sm:flex-row items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs sm:text-sm font-bold transition cursor-pointer"
                >
                  <QrCode className="w-4 h-4 shrink-0 text-[#FFD100]" />
                  <span>QR Scan</span>
                </button>
                <button
                  onClick={() => selectTab('directory')}
                  className="inline-flex flex-col sm:flex-row items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs sm:text-sm font-bold transition cursor-pointer"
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
                accent="border-l-4 border-l-[#FFD100]"
                iconBg="bg-yellow-100 text-[#111827]"
              />
              <StatCard
                title="Biometric Face IDs"
                value={stats?.enrolled_faces ?? '—'}
                icon={ShieldCheck}
                accent="border-l-4 border-l-[#111827]"
                iconBg="bg-slate-100 text-[#111827]"
              />
              <StatCard
                title="Registered Households"
                value={stats?.total_households ?? '—'}
                icon={Home}
                accent="border-l-4 border-l-[#FFD100]"
                iconBg="bg-yellow-100 text-[#111827]"
              />
              <StatCard
                title="EPIC Cards Linked"
                value={stats?.voters_linked ?? '—'}
                icon={Vote}
                accent="border-l-4 border-l-[#111827]"
                iconBg="bg-slate-100 text-[#111827]"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Polling & Street Breakdown */}
              <div className="bg-white rounded-lg border border-slate-300 shadow-2xs overflow-hidden">
                <div className="px-5 py-3 bg-[#111827] text-[#FFD100] border-b-2 border-[#FFD100] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#FFD100]" />
                  <h3 className="font-bold text-sm uppercase tracking-wide">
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
                            className="p-3 rounded-lg bg-yellow-50/70 border border-yellow-300 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-bold text-slate-900">
                                Polling Station {b.booth_no}
                              </span>
                              <span className="px-2.5 py-0.5 rounded bg-[#111827] text-[#FFD100] text-xs font-bold">
                                {b.count} voters ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-yellow-200 overflow-hidden">
                              <div
                                className="h-full bg-[#111827] rounded-full"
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
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {st.name}
                          </span>
                          <span className="px-2.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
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
              <div className="bg-white rounded-lg border border-slate-300 shadow-2xs overflow-hidden">
                <div className="px-5 py-3 bg-[#111827] text-[#FFD100] border-b-2 border-[#FFD100] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#FFD100]" />
                  <h3 className="font-bold text-sm uppercase tracking-wide">
                    Recent Verification Logs
                  </h3>
                </div>
                <div className="p-5">
                  {scanLogs.length ? (
                    <div className="divide-y divide-slate-200">
                      {scanLogs.map((log) => (
                        <div
                          key={log.id}
                          className="py-2.5 flex items-center justify-between text-xs"
                        >
                          <div>
                            {log.matched_resident ? (
                              <button
                                onClick={() => openResidentInDirectory(log.matched_resident.id)}
                                className="font-bold text-[#111827] hover:underline cursor-pointer"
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
                            className={`px-2 py-0.5 rounded font-semibold ${
                              log.status === 'matched'
                                ? 'bg-emerald-50 text-[#138808] border border-emerald-200'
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

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFD100] text-[#111827] border-t-2 border-[#111827] grid grid-cols-5 shadow-lg print:hidden">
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
              className={`flex flex-col items-center justify-center py-2 px-1 text-[10px] font-bold transition cursor-pointer ${
                active ? 'bg-[#111827] text-[#FFD100]' : 'text-[#111827]'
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
    <div className={`bg-white rounded-lg border border-slate-300 shadow-2xs p-5 flex items-center justify-between ${accent}`}>
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{title}</p>
        <p className="text-2xl font-extrabold text-slate-900 mt-1">{value}</p>
      </div>
      <div className={`p-3 rounded-lg ${iconBg}`}>
        <Icon className="w-6 h-6" />
      </div>
    </div>
  );
}
