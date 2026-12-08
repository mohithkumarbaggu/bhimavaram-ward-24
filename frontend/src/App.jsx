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
    <div className="min-h-screen flex flex-col bg-[#F4F6F9]">
      {/* National Tricolor Top Accent */}
      <div className="h-1.5 w-full grid grid-cols-3 print:hidden">
        <div className="bg-[#FF9933]" />
        <div className="bg-white" />
        <div className="bg-[#138808]" />
      </div>

      {/* Government Utility Bar */}
      <div className="bg-[#0B2545] text-slate-200 text-[11px] py-1.5 px-3 sm:px-6 border-b border-slate-700/60 print:hidden">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium tracking-wide truncate">
            <span className="hidden sm:inline">ఆంధ్రప్రదేశ్ ప్రభుత్వం</span>
            <span className="hidden sm:inline text-slate-500">|</span>
            <span className="uppercase truncate">Govt. of Andhra Pradesh &bull; Bhimavaram</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="sm:hidden">Offline</span>
              <span className="hidden sm:inline">Local Offline Server Active</span>
            </span>
            <span className="hidden md:inline text-slate-400">|</span>
            <span className="hidden md:inline text-slate-300">AC-59 Bhimavaram</span>
          </div>
        </div>
      </div>

      {/* Official Department Header */}
      <header className="bg-white border-b border-slate-300 shadow-2xs sticky top-0 z-30 print:hidden">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-[#0F3057] text-[#FF9933] border-2 border-[#D4AF37] flex items-center justify-center shadow-xs shrink-0">
              <Landmark className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-bold text-[#0F3057] truncate">
                భీమవరం పురపాలక సంఘం &mdash; వార్డు 24
              </p>
              <h1 className="text-sm sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
                BHIMAVARAM &mdash; WARD NO. 24
              </h1>
              <p className="hidden sm:block text-xs text-slate-600">
                Citizen Information, Electoral Roll &amp; Biometric / QR Verification System
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setActiveTab('import')}
              className={`md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded border text-[11px] font-semibold cursor-pointer ${
                activeTab === 'import'
                  ? 'bg-[#0F3057] text-white border-[#0F3057]'
                  : 'bg-slate-50 text-slate-700 border-slate-300'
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
            <div className="hidden md:block px-3.5 py-2 rounded-md bg-slate-50 border border-slate-300 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Enrolled Voters
              </p>
              <p className="text-base font-extrabold text-[#0F3057]">
                {stats?.total_residents ?? '—'}{' '}
                <span className="text-xs font-semibold text-emerald-700">
                  ({stats?.enrolled_faces ?? 0} Face IDs)
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Desktop Official Navy Navigation Bar */}
        <nav className="hidden md:block bg-[#0F3057] text-white border-t border-[#1B4370]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => selectTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold transition whitespace-nowrap cursor-pointer border-b-3 ${
                    active
                      ? 'bg-[#174276] text-white border-[#FF9933]'
                      : 'text-slate-200 border-transparent hover:bg-[#163D6B] hover:text-white'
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

      {/* Official Notice Strip */}
      <div className="bg-amber-50 border-b border-amber-200 px-3 sm:px-6 py-1.5 sm:py-2 text-[11px] sm:text-xs text-amber-950 print:hidden">
        <div className="max-w-7xl mx-auto flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded bg-[#0F3057] text-white font-bold text-[10px] uppercase tracking-wider shrink-0">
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
            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Total Citizens / Voters"
                value={stats?.total_residents ?? '—'}
                icon={Users}
                accent="border-l-4 border-l-[#0F3057]"
                iconBg="bg-[#0F3057]/10 text-[#0F3057]"
              />
              <StatCard
                title="Biometric Face IDs"
                value={stats?.enrolled_faces ?? '—'}
                icon={ShieldCheck}
                accent="border-l-4 border-l-[#138808]"
                iconBg="bg-emerald-50 text-[#138808]"
              />
              <StatCard
                title="Registered Households"
                value={stats?.total_households ?? '—'}
                icon={Home}
                accent="border-l-4 border-l-[#FF9933]"
                iconBg="bg-amber-50 text-amber-700"
              />
              <StatCard
                title="EPIC Cards Linked"
                value={stats?.voters_linked ?? '—'}
                icon={Vote}
                accent="border-l-4 border-l-sky-700"
                iconBg="bg-sky-50 text-sky-700"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Polling & Street Breakdown */}
              <div className="bg-white rounded-lg border border-slate-300 shadow-2xs overflow-hidden">
                <div className="px-5 py-3 bg-[#0F3057] text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#FF9933]" />
                  <h3 className="font-bold text-sm uppercase tracking-wide">
                    Ward 24 Polling Booths &amp; Localities
                  </h3>
                </div>
                <div className="p-5">
                  {stats?.booths?.length ? (
                    <div className="space-y-2.5 mb-4">
                      {stats.booths.map((b) => (
                        <div
                          key={b.booth_no}
                          className="flex items-center justify-between text-sm p-2.5 rounded bg-slate-50 border border-slate-200"
                        >
                          <span className="font-semibold text-slate-800">
                            Polling Station {b.booth_no}
                          </span>
                          <span className="px-2.5 py-0.5 rounded bg-[#0F3057] text-white text-xs font-bold">
                            {b.count} voters
                          </span>
                        </div>
                      ))}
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
                <div className="px-5 py-3 bg-[#0F3057] text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#FF9933]" />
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
                                className="font-bold text-[#0F3057] hover:underline cursor-pointer"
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

      {/* Official Government Footer (Desktop) */}
      <footer className="hidden md:block bg-[#0B2545] text-slate-300 text-xs py-4 px-4 sm:px-6 border-t-4 border-[#FF9933] print:hidden">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <p>
            &copy; 2026 Bhimavaram Municipality &mdash; Ward No. 24 Secretariat, West Godavari District, Andhra Pradesh.
          </p>
          <p className="text-slate-400">
            100% Offline Local Database &bull; Biometric &amp; QR Citizen Portal
          </p>
        </div>
      </footer>

      {/* Mobile Bottom App Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0F3057] text-white border-t-2 border-[#FF9933] grid grid-cols-5 shadow-lg print:hidden">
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
              className={`flex flex-col items-center justify-center py-2 px-1 text-[10px] font-semibold transition cursor-pointer ${
                active ? 'bg-[#174276] text-[#FF9933]' : 'text-slate-200'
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
