import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Home,
  Printer,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { assetUrl } from '../api';
import AadhaarSection from './AadhaarSection';

export default function VerifiedCitizenPage({
  resident,
  method = 'Biometric Verification',
  confidence = null,
  onBack,
  onSelectFamilyMember,
  onResidentUpdated,
}) {
  if (!resident) return null;

  const todayStr = new Date()
    .toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    .replace(/\//g, '-');

  const genderDisplay =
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
    : 'తండ్రి / సంరక్షకుని పేరు / Guardian Name';

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#111827] hover:bg-[#000000] text-white text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Scanner
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#138808] hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
          <a
            href={assetUrl(`/api/residents/${resident.id}/qr`)}
            download={`ward24_qr_${resident.epic_id || resident.id}.png`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold"
          >
            <Download className="w-4 h-4" />
            Save QR
          </a>
        </div>
      </div>

      {/* Official Government Verification Sheet */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden print:border print:shadow-none">
        {/* Verified Status Strip */}
        <div className="bg-[#111827] text-white px-5 py-3.5 border-b-4 border-[#FFD100] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#FFD100] shrink-0" />
            <div>
              <p className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                Government of Andhra Pradesh &bull; Bhimavaram Municipality
              </p>
              <h2 className="text-sm sm:text-base font-extrabold tracking-wide uppercase">
                Verified Citizen &amp; Electoral Record &mdash; Ward No. 24
              </h2>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#138808] text-white text-xs font-bold">
            <CheckCircle2 className="w-4 h-4" />
            {confidence !== null ? `${confidence}% Match · ${method}` : method}
          </div>
        </div>

        <div className="p-4 sm:p-7 space-y-6">
          {/* Front & Back Official e-EPIC Card */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* FRONT */}
            <div className="rounded-lg border-2 border-amber-300 bg-gradient-to-br from-amber-50/70 via-white to-emerald-50/60 p-4 flex flex-col justify-between">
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
                    className="w-24 h-28 rounded-md object-cover border border-slate-300 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-24 h-28 rounded-md bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                    <User className="w-9 h-9" />
                  </div>
                )}

                <div className="text-xs space-y-1.5 min-w-0 flex-1">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Name / పేరు</span>
                    <span className="font-bold text-slate-900 text-sm break-words block">
                      {resident.full_name}
                    </span>
                    {resident.telugu_name && resident.telugu_name !== resident.full_name && (
                      <span className="text-xs text-slate-700 block">{resident.telugu_name}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">{relationLabel}</span>
                    <span className="font-semibold text-slate-800 break-words">
                      {relationText}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Gender / లింగం</span>
                      <span className="font-semibold text-slate-800">{genderDisplay}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Age / వయస్సు</span>
                      <span className="font-semibold text-slate-800">{resident.age ?? '—'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-amber-200/80 text-center text-[10px] font-semibold text-slate-600">
                e-Electors Photo Identity Card &bull; e-ఓటరు ఫోటోగుర్తింపు కార్డు
              </div>
            </div>

            {/* BACK */}
            <div className="rounded-lg border-2 border-sky-200 bg-gradient-to-br from-sky-50/50 via-white to-amber-50/50 p-4 flex flex-col justify-between">
              <div className="flex gap-3.5 items-start">
                <div className="text-center shrink-0">
                  <img
                    src={assetUrl(`/api/residents/${resident.id}/qr`)}
                    alt="Voter QR"
                    className="w-28 h-28 rounded-md border border-slate-300 bg-white p-1"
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
                      BHIMAVARAM, WEST GODAVARI, ANDHRA PRADESH - 534202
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
                      Verification Date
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

          {/* Complete Official Details Table */}
          <div className="rounded-lg border border-slate-300 overflow-hidden">
            <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-300">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#111827]">
                Official Citizen &amp; Electoral Roll Details
              </h3>
            </div>
            <div className="divide-y divide-slate-200 text-xs sm:text-sm">
              <DetailRow label="ఓటరు సంఖ్య / EPIC No." value={resident.epic_id || '—'} mono />
              <DetailRow label="క్రమసంఖ్య / Serial No." value={resident.serial_no || '—'} />
              <DetailRow label="పూర్తి పేరు / Full Name" value={resident.full_name} />
              <DetailRow label="తెలుగు పేరు / Telugu Name" value={resident.telugu_name || '—'} />
              <DetailRow label={relationLabel} value={relationText} />
              <DetailRow label="వయస్సు & లింగం / Age & Gender" value={`${resident.age ?? '—'} yrs · ${genderDisplay}`} />
              <DetailRow label="ఇంటి నెం. / Door No." value={resident.door_no || '—'} />
              <DetailRow label="వీధి / Locality" value={resident.street_name || 'Bhimavaram Ward 24'} />
              <DetailRow
                label="నియోజకవర్గం / Assembly Constituency"
                value="59 - Bhimavaram (59 - భీమవరం)"
              />
              <DetailRow
                label="వార్డు & బూత్ నెం. / Ward & Booth"
                value={`Ward ${resident.ward_no || '24'} · Polling Station ${resident.booth_no || '—'}`}
              />
              <DetailRow
                label="పోలింగ్ కేంద్రం / Polling Station Address"
                value={resident.polling_station || 'Bhimavaram Ward 24 Polling Station'}
              />
              <DetailRow label="ఫోన్ / Phone" value={resident.phone || '—'} />
              <DetailRow
                label="ఆధార్ సంఖ్య / Aadhaar No."
                value={resident.aadhaar_number || (resident.aadhaar_last4 ? `XXXX-XXXX-${resident.aadhaar_last4}` : '—')}
                mono
              />
              {(resident.aadhaar_front_url || resident.aadhaar_back_url) && (
                <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center">
                  <div className="sm:col-span-5 text-slate-500 font-semibold">
                    ఆధార్ ఫోటోలు / Aadhaar Photos
                  </div>
                  <div className="sm:col-span-7 flex flex-wrap gap-3">
                    {resident.aadhaar_front_url && (
                      <a href={assetUrl(resident.aadhaar_front_url)} target="_blank" rel="noreferrer" className="block">
                        <img
                          src={assetUrl(resident.aadhaar_front_url)}
                          alt="Aadhaar Front"
                          className="w-36 h-24 object-cover rounded-lg border border-slate-300"
                        />
                        <span className="text-[10px] text-slate-500 block mt-0.5">Front</span>
                      </a>
                    )}
                    {resident.aadhaar_back_url && (
                      <a href={assetUrl(resident.aadhaar_back_url)} target="_blank" rel="noreferrer" className="block">
                        <img
                          src={assetUrl(resident.aadhaar_back_url)}
                          alt="Aadhaar Back"
                          className="w-36 h-24 object-cover rounded-lg border border-slate-300"
                        />
                        <span className="text-[10px] text-slate-500 block mt-0.5">Back</span>
                      </a>
                    )}
                  </div>
                </div>
              )}
              {resident.household?.ration_card_no && (
                <DetailRow
                  label="రేషన్ కార్డ్ / Ration Card"
                  value={`${resident.household.ration_card_type || 'Card'} · ${resident.household.ration_card_no}`}
                />
              )}
              {resident.welfare_schemes?.length > 0 && (
                <DetailRow
                  label="సంక్షేమ పథకాలు / Welfare Schemes"
                  value={resident.welfare_schemes.join(', ')}
                />
              )}
            </div>
          </div>

          {/* Aadhaar Number & Front/Back Document Upload */}
          <AadhaarSection resident={resident} onUpdated={onResidentUpdated} />

          {/* Linked Household Members */}
          {resident.family_members?.length > 0 && (
            <div className="rounded-lg border border-slate-300 overflow-hidden">
              <div className="bg-[#111827] text-white px-4 py-2.5 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#FFD100]" />
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Household / Same Door No. Family Members ({resident.family_members.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-200">
                {resident.family_members.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => onSelectFamilyMember?.(m.id)}
                    className="px-4 py-3 flex items-center justify-between text-xs sm:text-sm hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Home className="w-4 h-4 text-slate-400 shrink-0" />
                      <div>
                        <p className="font-bold text-[#111827]">{m.full_name}</p>
                        <p className="text-xs text-slate-500">
                          {m.relation_to_head || 'Member'} &middot; {m.age ?? '—'} yrs &middot; {m.gender || '—'}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-600">
                      {m.epic_id || '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailRow({ label, value, mono = false }) {
  return (
    <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
      <div className="sm:col-span-5 text-slate-500 font-semibold">{label}</div>
      <div className={`sm:col-span-7 font-bold text-slate-900 ${mono ? 'font-mono' : ''}`}>
        {value}
      </div>
    </div>
  );
}

