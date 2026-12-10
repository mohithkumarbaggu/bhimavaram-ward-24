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
  MoreHorizontal,
  QrCode,
  ScanFace,
  Shield,
  ShieldCheck,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { api } from './api';
import FaceScanView from './components/FaceScanView';
import QrScannerView from './components/QrScannerView';
import DirectoryView from './components/DirectoryView';
import HouseholdsView from './components/HouseholdsView';
import ImportExportView from './components/ImportExportView';
import PasscodeGate from './components/PasscodeGate';
import VerifiedCitizenPage from './components/VerifiedCitizenPage';
import AdminPanelView from './components/AdminPanelView';

const TABS = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'scan', label: 'Face & QR Scan', icon: ScanFace },
  { id: 'directory', label: 'Electoral & Ward Roll', icon: Users },
  { id: 'households', label: 'Households', icon: Home },
  { id: 'import', label: 'Import / Export', icon: FileSpreadsheet },
  { id: 'admin', label: 'Admin Panel', icon: Shield },
];

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      const raw = sessionStorage.getItem('ward24_session');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const unlocked = Boolean(session?.token);
  const isAdmin = session?.role !== 'volunteer';
  const visibleTabs = isAdmin
    ? TABS
    : TABS.filter((t) => t.id !== 'import' && t.id !== 'admin');

  const [activeTab, setActiveTab] = useState('overview');
  const [scannerMode, setScannerMode] = useState('face');
  const [showOthersMenu, setShowOthersMenu] = useState(false);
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
    setShowOthersMenu(false);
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

  function handleUnlock(authData) {
    sessionStorage.setItem('ward24_session', JSON.stringify(authData));
    setSession(authData);
    setActiveTab('overview');
  }

  function handleLock() {
    sessionStorage.removeItem('ward24_session');
    setSession(null);
    setVerifiedData(null);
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

      {/* Modern Sticky Header */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30 print:hidden">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/ward24-logo.jpg"
              alt="Mana 24th Ward Logo"
              className="w-10 h-10 rounded-full object-cover border-2 border-[#FFD100] shadow-xs shrink-0 bg-white"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                <span className="sm:hidden">Mana 24th Ward</span>
                <span className="hidden sm:inline">Bhimavaram Ward 24</span>
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                తెలుగుదేశం పార్టీ &bull; Citizen Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${
                isAdmin
                  ? 'bg-[#FFD100] text-slate-950'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}
            >
              {session?.displayName || (isAdmin ? 'Ward Admin' : 'Volunteer')}
            </span>
            {isAdmin && (
              <>
                <button
                  onClick={() => selectTab('admin')}
                  className={`md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                    activeTab === 'admin'
                      ? 'bg-slate-900 text-[#FFD100] border-slate-900'
                      : 'bg-amber-50 text-slate-900 border-amber-300'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  Admin
                </button>
                <button
                  onClick={() => selectTab('import')}
                  className={`md:hidden inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                    activeTab === 'import'
                      ? 'bg-slate-900 text-[#FFD100] border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  CSV
                </button>
              </>
            )}
            <button
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer transition"
              title="Lock Portal"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>

        {/* Simple Desktop Tabs */}
        <nav className="hidden md:flex max-w-6xl mx-auto px-6 gap-1 border-t border-slate-100">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => selectTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#FFD100] text-slate-900 bg-amber-50/50'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-10">
        {verifiedData ? (
          <VerifiedCitizenPage
            resident={verifiedData.resident}
            method={verifiedData.method}
            confidence={verifiedData.confidence}
            isAdmin={isAdmin}
            onBack={() => setVerifiedData(null)}
            onSelectFamilyMember={openVerifiedById}
            onResidentUpdated={(updated) =>
              setVerifiedData((prev) => (prev ? { ...prev, resident: { ...prev.resident, ...updated } } : prev))
            }
          />
        ) : (
          <>
            {activeTab === 'scan' && (
              <div className="max-w-3xl mx-auto space-y-3.5">
                <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-white border border-slate-200 shadow-xs">
                  <button
                    type="button"
                    onClick={() => setScannerMode('face')}
                    className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                      scannerMode === 'face'
                        ? 'bg-[#111827] text-[#FFD100] shadow-sm'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <ScanFace className="w-4 h-4" />
                    Face Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => setScannerMode('qr')}
                    className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                      scannerMode === 'qr'
                        ? 'bg-[#111827] text-[#FFD100] shadow-sm'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <QrCode className="w-4 h-4" />
                    QR Scanner
                  </button>
                </div>

                {scannerMode === 'face' ? (
                  <FaceScanView
                    onOpenResident={openResidentInDirectory}
                    onDataChanged={refreshDashboard}
                    onVerified={setVerifiedData}
                  />
                ) : (
                  <QrScannerView
                    onOpenResident={openResidentInDirectory}
                    onVerified={setVerifiedData}
                  />
                )}
              </div>
            )}

        {activeTab === 'overview' && (
          <div className="space-y-5 sm:space-y-6">
            {/* Simple Search Hero Card */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-4">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                  Search Ward 24 Citizens
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Find any voter by English or Telugu name, EPIC ID, or Door Number
                </p>
              </div>

              <form onSubmit={handleQuickSearchSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Enter Name, EPIC ID, or Door No..."
                  className="flex-1 rounded-2xl border border-slate-300 bg-slate-50/80 px-4 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFD100]"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-2xl bg-[#FFD100] hover:bg-amber-400 text-slate-950 text-sm font-bold cursor-pointer transition shadow-xs shrink-0"
                >
                  Search
                </button>
              </form>

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <button
                  onClick={() => {
                    setScannerMode('face');
                    selectTab('scan');
                  }}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-[#111827] hover:bg-slate-800 text-[#FFD100] text-xs sm:text-sm font-bold cursor-pointer transition shadow-xs"
                >
                  <ScanFace className="w-4 h-4 shrink-0" />
                  <span>Face Scan</span>
                </button>
                <button
                  onClick={() => {
                    setScannerMode('qr');
                    selectTab('scan');
                  }}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-slate-900 border border-amber-200 text-xs sm:text-sm font-bold cursor-pointer transition"
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span>QR Scan</span>
                </button>
                <button
                  onClick={() => selectTab('directory')}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold cursor-pointer transition"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>All Voters</span>
                </button>
              </div>
            </div>

            {/* Clean Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                title="Total Voters"
                value={stats?.total_residents ?? '—'}
                icon={Users}
                accent=""
                iconBg="bg-amber-100 text-amber-900"
              />
              <StatCard
                title="Face IDs"
                value={stats?.enrolled_faces ?? '—'}
                icon={ShieldCheck}
                accent=""
                iconBg="bg-emerald-50 text-emerald-700"
              />
              <StatCard
                title="Households"
                value={stats?.total_households ?? '—'}
                icon={Home}
                accent=""
                iconBg="bg-slate-100 text-slate-800"
              />
              <StatCard
                title="EPIC Linked"
                value={stats?.voters_linked ?? '—'}
                icon={Vote}
                accent=""
                iconBg="bg-amber-50 text-amber-800"
              />
            </div>

            {/* Simple Booth Breakdown */}
            {stats?.booths?.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-amber-600" />
                  Ward 24 Polling Booths
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {stats.booths.map((b) => (
                    <div
                      key={b.booth_no}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                    >
                      <span className="text-sm font-semibold text-slate-700">
                        Booth {b.booth_no}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFD100] text-slate-950 text-xs font-bold">
                        {b.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'directory' && (
          <DirectoryView
            selectedResidentId={selectedResidentId}
            initialQuery={quickSearch}
            isAdmin={isAdmin}
            onOpenFullPage={(resident) =>
              setVerifiedData({ resident, method: 'Electoral Roll Record', confidence: null })
            }
            onClearSelected={() => setSelectedResidentId(null)}
            onDataChanged={refreshDashboard}
          />
        )}

        {activeTab === 'households' && (
          <HouseholdsView
            onOpenResident={openVerifiedById}
            onDataChanged={refreshDashboard}
          />
        )}

        {activeTab === 'import' && isAdmin && (
          <ImportExportView onDataChanged={refreshDashboard} />
        )}

        {activeTab === 'admin' && isAdmin && <AdminPanelView />}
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

      {/* Others / More Features Bottom Sheet (Mobile) */}
      {showOthersMenu && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end print:hidden"
          onClick={() => setShowOthersMenu(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl border-t border-slate-200 p-5 pb-8 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">More Features &amp; Tools</h3>
                <p className="text-[11px] text-slate-500">
                  Signed in as {session?.displayName || (isAdmin ? 'Ward Admin' : 'Volunteer')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOthersMenu(false)}
                className="p-2 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setScannerMode('face');
                  selectTab('scan');
                }}
                className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200 text-slate-900 cursor-pointer text-left"
              >
                <span className="p-2 rounded-xl bg-[#111827] text-[#FFD100]">
                  <ScanFace className="w-4 h-4" />
                </span>
                <span>Face Scan</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setScannerMode('qr');
                  selectTab('scan');
                }}
                className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200 text-slate-900 cursor-pointer text-left"
              >
                <span className="p-2 rounded-xl bg-[#FFD100] text-[#111827]">
                  <QrCode className="w-4 h-4" />
                </span>
                <span>QR Scanner</span>
              </button>

              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => selectTab('admin')}
                    className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-amber-50/70 hover:bg-amber-100 border border-amber-200 text-slate-900 cursor-pointer text-left"
                  >
                    <span className="p-2 rounded-xl bg-[#111827] text-[#FFD100]">
                      <Shield className="w-4 h-4" />
                    </span>
                    <span>Admin Panel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectTab('import')}
                    className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200 text-slate-900 cursor-pointer text-left"
                  >
                    <span className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
                      <FileSpreadsheet className="w-4 h-4" />
                    </span>
                    <span>Import / Export</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowOthersMenu(false);
                  handleLock();
                }}
                className="col-span-2 flex items-center justify-center gap-2 p-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>Lock Portal / Switch Account</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modern Frosted Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] grid grid-cols-5 px-1.5 pt-1.5 pb-[calc(0.35rem+env(safe-area-inset-bottom))] print:hidden">
        {[
          { id: 'overview', label: 'Home', icon: LayoutDashboard },
          { id: 'scan', label: 'Face & QR', icon: ScanFace },
          { id: 'directory', label: 'Voters', icon: Users },
          { id: 'households', label: 'Houses', icon: Home },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = !showOthersMenu && activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => selectTab(tab.id)}
              className="flex flex-col items-center justify-center py-1 gap-1 cursor-pointer"
            >
              <span
                className={`px-3 py-1 rounded-full transition-all ${
                  active ? 'bg-[#111827] text-[#FFD100] shadow-xs' : 'text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span
                className={`text-[10px] leading-none transition-colors ${
                  active ? 'font-bold text-slate-900' : 'font-medium text-slate-500'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setShowOthersMenu((v) => !v)}
          className="flex flex-col items-center justify-center py-1 gap-1 cursor-pointer"
        >
          <span
            className={`px-3 py-1 rounded-full transition-all ${
              showOthersMenu || activeTab === 'admin' || activeTab === 'import'
                ? 'bg-[#111827] text-[#FFD100] shadow-xs'
                : 'text-slate-400'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </span>
          <span
            className={`text-[10px] leading-none transition-colors ${
              showOthersMenu || activeTab === 'admin' || activeTab === 'import'
                ? 'font-bold text-slate-900'
                : 'font-medium text-slate-500'
            }`}
          >
            Others
          </span>
        </button>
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
