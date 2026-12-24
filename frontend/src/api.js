const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function assetUrl(path) {
  if (!path) return '';
  if (path.startsWith('http') || path.startsWith('data:')) return path;
  return `${BASE}${path}`;
}

function getActorHeaders() {
  try {
    const raw = sessionStorage.getItem('ward24_session');
    if (!raw) return {};
    const s = JSON.parse(raw);
    return {
      'X-Actor-Name': s.displayName || 'Ward Staff',
      'X-Actor-Role': s.role || 'admin',
    };
  } catch {
    return {};
  }
}

async function request(path, options = {}) {
  const mergedHeaders = {
    ...getActorHeaders(),
    ...(options.headers || {}),
  };
  const res = await fetch(`${BASE}${path}`, { ...options, headers: mergedHeaders });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    return res.json();
  }
  return res;
}

export const api = {
  getStats: () => request('/api/stats'),
  getScanLogs: (limit = 15) => request(`/api/scan-logs?limit=${limit}`),

  listResidents: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    });
    return request(`/api/residents?${qs.toString()}`);
  },

  getResident: (id) => request(`/api/residents/${id}`),

  createResident: (data) =>
    request('/api/residents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  updateResident: (id, data) =>
    request(`/api/residents/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  deleteResident: (id) =>
    request(`/api/residents/${id}`, {
      method: 'DELETE',
    }),

  enrollFaceFile: (residentId, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request(`/api/residents/${residentId}/enroll-face`, {
      method: 'POST',
      body: fd,
    });
  },

  enrollFaceBase64: (residentId, imageBase64, faceEmbedding = null) =>
    request(`/api/residents/${residentId}/enroll-face`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: imageBase64,
        ...(Array.isArray(faceEmbedding) ? { face_embedding: faceEmbedding } : {}),
      }),
    }),

  saveAadhaar: (residentId, payload) =>
    request(`/api/residents/${residentId}/aadhaar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  faceSearchEmbedding: (embedding, scanType = 'webcam', minConfidence = 70) =>
    request('/api/face-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embedding,
        scan_type: scanType,
        min_confidence: minConfidence,
      }),
    }),

  faceSearchBase64: (imageBase64, scanType = 'webcam', minConfidence = 70) => {
    const fd = new FormData();
    fd.append('image_base64', imageBase64);
    fd.append('scan_type', scanType);
    fd.append('min_confidence', String(minConfidence));
    return request('/api/face-search', {
      method: 'POST',
      body: fd,
    });
  },

  faceSearchFile: (file, minConfidence = 70) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('scan_type', 'upload');
    fd.append('min_confidence', String(minConfidence));
    return request('/api/face-search', {
      method: 'POST',
      body: fd,
    });
  },

  listHouseholds: (q = '', limit = 30) => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    qs.set('limit', String(limit));
    return request(`/api/households?${qs.toString()}`);
  },

  createHousehold: (data) =>
    request('/api/households', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  importFile: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('/api/import', {
      method: 'POST',
      body: fd,
    });
  },

  qrLookup: (code) => request(`/api/qr-lookup?code=${encodeURIComponent(code)}`),

  verifyPasscode: (passcode, role = 'admin', worker_name = '') =>
    request('/api/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode, role, worker_name }),
    }),

  changePasscode: (current_passcode, new_passcode, target_role = 'admin') =>
    request('/api/auth/change-passcode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_passcode, new_passcode, target_role }),
    }),

  listWorkers: () => request('/api/admin/workers'),

  createWorker: (data) =>
    request('/api/admin/workers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  updateWorker: (id, data) =>
    request(`/api/admin/workers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  deleteWorker: (id) =>
    request(`/api/admin/workers/${id}`, {
      method: 'DELETE',
    }),

  listAdminLogs: (limit = 100) => request(`/api/admin/logs?limit=${limit}`),

  getWhatsAppContacts: () => request('/api/admin/whatsapp-contacts'),
  setWhatsAppConsent: (payload) =>
    request('/api/admin/whatsapp-consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  uploadWhatsAppImage: (image_base64) =>
    request('/api/admin/whatsapp-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_base64 }),
    }),

  getWardServices: () => request('/api/ward-alerts'),

  createWardAlert: (payload) =>
    request('/api/ward-alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteWardAlert: (id) =>
    request(`/api/ward-alerts/${id}`, {
      method: 'DELETE',
    }),

  createHealthRequest: (payload) =>
    request('/api/health-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateHealthRequestStatus: (
    id,
    status,
    notes = undefined,
    prescription = undefined,
    prescriptionImageBase64 = undefined
  ) =>
    request(`/api/health-requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(status !== undefined ? { status } : {}),
        ...(notes !== undefined ? { notes } : {}),
        ...(prescription !== undefined ? { prescription } : {}),
        ...(prescriptionImageBase64 ? { prescription_image_base64: prescriptionImageBase64 } : {}),
      }),
    }),
};

