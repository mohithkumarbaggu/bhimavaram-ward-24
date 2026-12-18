export const MEDICAL_QUESTIONS = [
  { key: 'bp', label: 'Blood Pressure (BP)' },
  { key: 'sugar', label: 'Diabetes / Blood Sugar' },
  { key: 'fever', label: 'Fever / Cold / Cough' },
  { key: 'eye', label: 'Eye / Vision Checkup' },
  { key: 'heart', label: 'Heart / Chest Pain' },
  { key: 'joints', label: 'Joint / Knee / Back Pain' },
  { key: 'regular_meds', label: 'Taking Regular Medicines?' },
  { key: 'doctor_consult', label: 'Doctor Consultation Done?' },
];

export function parseHealthRecord(rec) {
  const fallbackDate = rec?.created_at ? String(rec.created_at).slice(0, 10) : '';
  const raw = String(rec?.notes || '').trim();
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      return {
        campDate: parsed.camp_date || fallbackDate,
        questions: parsed.questions && typeof parsed.questions === 'object' ? parsed.questions : {},
        problems: String(parsed.problems || '').trim(),
        prescriptionUrl: String(parsed.prescription_url || '').trim(),
      };
    } catch {
      // fall through to plain text
    }
  }
  return {
    campDate: fallbackDate,
    questions: {},
    problems: raw,
    prescriptionUrl: '',
  };
}

export function serializeHealthNotes({ campDate, questions, problems, prescriptionUrl }) {
  return JSON.stringify({
    camp_date: campDate || new Date().toISOString().slice(0, 10),
    questions: questions || {},
    problems: String(problems || '').trim(),
    ...(prescriptionUrl ? { prescription_url: prescriptionUrl } : {}),
  });
}

export function formatCampDate(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

