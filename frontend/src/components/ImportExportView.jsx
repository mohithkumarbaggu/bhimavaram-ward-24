import { useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '../api';

export default function ImportExportView({ onDataChanged }) {
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    setErrorMsg('');
    try {
      const res = await api.importFile(file);
      setImportResult(res);
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Bulk Import */}
      <div className="bg-white rounded-lg border border-slate-300 shadow-2xs p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b-2 border-[#111827]">
          <div className="p-2 rounded bg-[#111827] text-white">
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Bulk Import Ward / Voter Roll</h3>
            <p className="text-xs text-slate-500">
              Upload CSV or Excel (.xlsx) files with resident &amp; voter columns
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Supported columns: <code className="bg-slate-100 px-1 rounded">full_name</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">telugu_name</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">door_no</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">street_name</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">epic_id</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">booth_no</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">serial_no</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">phone</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">age</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">gender</code>,{' '}
          <code className="bg-slate-100 px-1 rounded">welfare_schemes</code>.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer transition">
            <FileSpreadsheet className="w-4 h-4" />
            {importing ? 'Importing...' : 'Choose CSV / Excel File'}
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleImport}
              disabled={importing}
              className="hidden"
            />
          </label>

          <a
            href="/api/import/template"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            Download CSV Template
          </a>
        </div>

        {importResult && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Imported <strong>{importResult.imported_residents}</strong> residents and created{' '}
              <strong>{importResult.created_households}</strong> households.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Export */}
      <div className="bg-white rounded-lg border border-slate-300 shadow-2xs p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b-2 border-[#138808]">
          <div className="p-2 rounded bg-[#138808] text-white">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Export Ward 24 Data</h3>
            <p className="text-xs text-slate-500">
              Download the complete resident directory with household &amp; face status
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Exports include resident demographics, EPIC ID, booth &amp; serial numbers, door number, street, welfare schemes, ration card numbers, and face enrollment status.
        </p>

        <div className="flex flex-wrap gap-3 pt-2">
          <a
            href="/api/export?format=xlsx"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel (.xlsx)
          </a>

          <a
            href="/api/export?format=csv"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
          >
            <Download className="w-4 h-4" />
            Export CSV (.csv)
          </a>
        </div>
      </div>
    </div>
  );
}

