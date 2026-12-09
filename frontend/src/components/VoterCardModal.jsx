import { Camera, Download, Edit3, Printer, Upload, User, X } from 'lucide-react';
import { assetUrl } from '../api';
import AadhaarSection from './AadhaarSection';

export default function VoterCardModal({
  resident,
  onClose,
  onEdit,
  onEnrollFile,
  onStartCam,
  enrollWebcamOpen,
  videoRef,
  onCaptureCam,
  onStopCam,
  enrollStatus,
  onResidentUpdated,
}) {
  if (!resident) return null;

  const todayStr = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).replace(/\//g, '-');

  const genderTelugu =
    resident.gender === 'Female'
      ? 'స్త్రీ / Female'
      : resident.gender === 'Male'
      ? 'పు / Male'
      : resident.gender || '—';

  const relationText = resident.guardian_name || resident.relation_to_head || '—';
  const relationLabel = resident.relation_to_head?.startsWith('Husband')
    ? 'భర్త పేరు / Husband Name'
    : resident.relation_to_head?.startsWith('Mother')
    ? 'తల్లి పేరు / Mother Name'
    : 'తండ్రి / సంరక్షకుని పేరు / Guardian';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:bg-white print:p-0">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[94vh] overflow-y-auto shadow-2xl border border-slate-200 print:shadow-none print:border-none print:max-h-none">
        {/* Top Action Bar (hidden when printing) */}
        <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 sticky top-0 z-10 print:hidden">
          <h3 className="font-bold text-slate-900 text-sm sm:text-base">
            Digital Voter Information Card &mdash; {resident.epic_id || `ID #${resident.id}`}
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <a
              href={assetUrl(`/api/residents/${resident.id}/qr`)}
              download={`ward24_qr_${resident.epic_id || resident.id}.png`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              Download QR
            </a>
            {onEdit && (
              <button
                onClick={() => onEdit(resident)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable e-EPIC Style Document */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-900">
          {/* Header */}
          <div className="text-center border-b-2 border-rose-800/80 pb-3">
            <p className="text-sm font-bold text-slate-800">భారత ఎన్నికల సంఘం / పురపాలక సంఘం</p>
            <h2 className="text-lg font-extrabold tracking-wide text-slate-900 uppercase">
              ELECTION COMMISSION &bull; BHIMAVARAM WARD NO. 24
            </h2>
          </div>

          {/* Front & Back Card Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {/* FRONT CARD */}
            <div className="rounded-xl border-2 border-amber-300/80 bg-gradient-to-br from-amber-50/70 via-white to-emerald-50/60 p-4 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-amber-200 pb-2 mb-3">
                <div>
                  <p className="text-[11px] font-bold text-slate-800">భారత ఎన్నికల సంఘం</p>
                  <p className="text-[10px] font-extrabold tracking-wider text-slate-700 uppercase">
                    ELECTION COMMISSION OF INDIA
                  </p>
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-900">
                  {resident.epic_id || 'NO EPIC'}
                </span>
              </div>

              <div className="flex gap-3.5 items-start">
                {resident.photo_url ? (
                  <img
                    src={assetUrl(resident.photo_url)}
                    alt={resident.full_name}
                    className="w-24 h-28 rounded-lg object-cover border border-slate-300 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-24 h-28 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                    <User className="w-9 h-9" />
                  </div>
                )}

                <div className="text-xs space-y-1.5 min-w-0 flex-1">
                  <div>
                    <span className="text-[10px] text-slate-500 block">పేరు / Name</span>
                    <span className="font-bold text-slate-900 text-sm break-words">
                      {resident.full_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">{relationLabel}</span>
                    <span className="font-semibold text-slate-800 break-words">
                      {relationText}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <span className="text-[10px] text-slate-500 block">లింగం / Gender</span>
                      <span className="font-semibold text-slate-800">{genderTelugu}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">వయస్సు / Age</span>
                      <span className="font-semibold text-slate-800">{resident.age ?? '—'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-amber-200/80 text-center text-[10px] font-semibold text-slate-600">
                e-Electors Photo Identity Card &bull; e-ఓటరు ఫోటోగుర్తింపు కార్డు
              </div>
            </div>

            {/* BACK CARD */}
            <div className="rounded-xl border-2 border-sky-200 bg-gradient-to-br from-sky-50/50 via-white to-amber-50/50 p-4 shadow-xs flex flex-col justify-between">
              <div className="flex gap-3.5 items-start">
                <div className="text-center shrink-0">
                  <img
                    src={assetUrl(`/api/residents/${resident.id}/qr`)}
                    alt="Voter QR"
                    className="w-28 h-28 rounded-lg border border-slate-300 bg-white p-1"
                  />
                  <p className="font-mono text-[11px] font-bold text-slate-800 mt-1">
                    {resident.epic_id || `ID-${resident.id}`}
                  </p>
                </div>

                <div className="text-xs space-y-2 flex-1">
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      చిరునామా / Address
                    </span>
                    <p className="font-semibold text-slate-800 leading-relaxed">
                      Door No: {resident.door_no || '—'}, {resident.street_name || 'Ward No. 24'},
                      BHIMAVARAM, District - WEST GODAVARI, ANDHRA PRADESH - 534202
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Electoral Registration Officer
                    </span>
                    <p className="font-semibold text-slate-800">59 - Bhimavaram (Ward 24)</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Generated Date
                    </span>
                    <p className="font-mono font-semibold text-slate-800">{todayStr}</p>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-sky-200/80 flex items-center justify-between text-[10px] text-slate-500">
                <span>Ward No. {resident.ward_no || '24'} &middot; Bhimavaram</span>
                <span>Booth {resident.booth_no || '24/2'}</span>
              </div>
            </div>
          </div>

          {/* Middle Section: Large QR + Bilingual Details Table */}
          <div className="border-t border-b border-slate-200 py-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-4 flex flex-col items-center text-center border-r-0 md:border-r border-emerald-500/40 pr-0 md:pr-4">
              <img
                src={assetUrl(`/api/residents/${resident.id}/qr`)}
                alt="Large Voter QR"
                className="w-44 h-44 rounded-xl border border-slate-200 bg-white p-2"
              />
              <p className="text-xs text-slate-500 mt-2">Scan by Ward 24 QR Scanner</p>
              <p className="text-xs font-semibold text-slate-700 mt-1">
                ఎన్నికల తేదీ / Poll Date: <span className="font-mono">26/11/2026</span>
              </p>
              <p className="text-xs text-slate-600">
                సమయము / Timings: 07:00 AM - 05:00 PM
              </p>
            </div>

            <div className="md:col-span-8">
              <dl className="divide-y divide-slate-100 text-xs sm:text-sm">
                <InfoRow
                  label="ఓటరు ఫోటోగుర్తింపు కార్డు సంఖ్య / EPIC No."
                  value={resident.epic_id || '—'}
                  mono
                />
                <InfoRow
                  label="క్రమసంఖ్య / Serial No."
                  value={resident.serial_no || '—'}
                />
                <InfoRow
                  label="శాసనసభ నియోజకవర్గం / Assembly Constituency"
                  value="59 - Bhimavaram (59 - భీమవరం)"
                />
                <InfoRow
                  label="వార్డు & పోలింగ్ బూత్ / Ward & Booth No."
                  value={`Ward ${resident.ward_no || '24'} / Booth ${resident.booth_no || '24/2'}`}
                />
                <InfoRow
                  label="ఇంటి నెం. / Door No."
                  value={resident.door_no || '—'}
                />
                <InfoRow
                  label="ఫోన్ / Phone"
                  value={resident.phone || '—'}
                />
                <InfoRow
                  label="ఆధార్ సంఖ్య / Aadhaar No."
                  value={resident.aadhaar_number || (resident.aadhaar_last4 ? `XXXX-XXXX-${resident.aadhaar_last4}` : '—')}
                  mono
                />
                <InfoRow
                  label="పోలింగ్ కేంద్రం చిరునామా / Polling Station"
                  value={resident.polling_station || 'Bhimavaram Ward 24 Polling Station'}
                />
              </dl>
            </div>
          </div>

          {/* Aadhaar Number & Front/Back Photo Upload */}
          <AadhaarSection resident={resident} onUpdated={onResidentUpdated} />

          {/* Face Biometric Enrollment Controls (hidden on print) */}
          {onEnrollFile && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 print:hidden">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Face Biometric Status:{' '}
                  <span className={resident.face_enrolled ? 'text-emerald-700' : 'text-amber-700'}>
                    {resident.face_enrolled ? 'Enrolled for Face Scan' : 'Not Enrolled'}
                  </span>
                </p>
              </div>
              {enrollWebcamOpen ? (
                <div className="space-y-2">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full max-w-md rounded-lg bg-black aspect-video object-cover"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={onCaptureCam}
                      className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                    >
                      Capture &amp; Enroll
                    </button>
                    <button
                      onClick={onStopCam}
                      className="px-4 py-2 rounded-lg bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={onStartCam}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Update Face via Webcam
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => onEnrollFile(resident.id, e.target.files?.[0])}
                    />
                  </label>
                </div>
              )}
              {enrollStatus && (
                <p className="text-xs font-medium text-indigo-700">{enrollStatus}</p>
              )}
            </div>
          )}

          {/* Kindly Note Footer */}
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 text-[11px] text-slate-600 space-y-1">
            <p className="font-bold text-slate-800 text-center mb-1.5">
              దయచేసి గమనించండి / Kindly note that
            </p>
            <p>1. This Digital Ward 24 Voter Card is generated from local Bhimavaram Ward 24 records for quick verification.</p>
            <p>2. QR code can be scanned using the built-in Ward 24 QR Scanner to retrieve full household and polling details.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value, mono = false }) {
  return (
    <div className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3">
      <dt className="sm:col-span-6 text-slate-500 font-medium">{label} :</dt>
      <dd className={`sm:col-span-6 font-bold text-slate-900 ${mono ? 'font-mono' : ''}`}>
        {value}
      </dd>
    </div>
  );
}

