import crypto from 'crypto';
import QRCode from 'qrcode';

const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://oyvxjmqnuipekqymmhsm.supabase.co').replace(/\/+$/, '');
const SUPABASE_KEY =
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_KEY ||
  '';

const DEFAULT_ADMIN_PASSCODE_HASH = crypto.createHash('sha256').update('2424').digest('hex');
const DEFAULT_VOLUNTEER_PASSCODE_HASH = crypto.createHash('sha256').update('1124').digest('hex');

function sbHeaders(extra = {}) {
  const h = {
    apikey: SUPABASE_KEY,
    'Content-Type': 'application/json',
    ...extra,
  };
  if (SUPABASE_KEY.startsWith('eyJ')) {
    h.Authorization = `Bearer ${SUPABASE_KEY}`;
  }
  return h;
}

async function sbFetch(path, options = {}) {
  if (!SUPABASE_KEY) {
    throw new Error('SUPABASE_SECRET_KEY environment variable is not set in Vercel.');
  }
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers: sbHeaders(options.headers || {}),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = (data && (data.message || data.error)) || `Supabase error (${res.status})`;
    throw new Error(msg);
  }
  return { data, headers: res.headers };
}

async function sbCount(table, filter = '') {
  const { headers } = await sbFetch(`/rest/v1/${table}?select=id${filter ? `&${filter}` : ''}`, {
    method: 'HEAD',
    headers: { Prefer: 'count=exact', Range: '0-0' },
  });
  const cr = headers.get('content-range') || '0/0';
  const total = parseInt(cr.split('/')[1] || '0', 10);
  return Number.isNaN(total) ? 0 : total;
}

function phoneticKey(text) {
  if (!text) return '';
  let s = text.toLowerCase();
  s = s.replace(/rao/g, 'ravu').replace(/x/g, 'ksh');
  s = s.replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/aa/g, 'a');
  s = s.replace(/ph/g, 'f').replace(/w/g, 'v');
  s = s.replace(/(k|g|c|j|t|d|p|b)h/g, '$1');
  s = s.replace(/sh/g, 's');
  s = s.replace(/([a-z])\1+/g, '$1');
  return s.replace(/[^a-z0-9]/g, '');
}

function formatResident(r) {
  return {
    ...r,
    welfare_schemes: Array.isArray(r.welfare_schemes) ? r.welfare_schemes : [],
    photo_url:
      r.photo_url ||
      (r.photo_path
        ? `${SUPABASE_URL}/storage/v1/object/public/ward24-photos/${r.photo_path}`
        : null),
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Actor-Name,X-Actor-Role');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const actorRole = String(req.headers['x-actor-role'] || '').toLowerCase();
  const actorName = String(req.headers['x-actor-name'] || '').trim() || 'Ward Admin';

  async function logActivity(name, role, action, details = '') {
    try {
      await sbFetch('/rest/v1/activity_logs', {
        method: 'POST',
        body: JSON.stringify({ actor_name: name, actor_role: role, action, details }),
      });
    } catch {}
  }

  try {
    // 1. Auth Verify (Ward Admin & Volunteer)
    if (pathname === '/api/auth/verify' && req.method === 'POST') {
      const body = req.body || {};
      const role = String(body.role || 'admin').trim().toLowerCase() === 'volunteer' ? 'volunteer' : 'admin';
      const code = String(body.passcode || '').trim();
      const workerName = String(body.worker_name || '').trim();
      if (!code) return res.status(400).json({ detail: 'Passcode is required.' });
      const hash = crypto.createHash('sha256').update(code).digest('hex');

      if (role === 'volunteer') {
        try {
          const { data: workers } = await sbFetch(
            `/rest/v1/workers?is_active=is.true&passcode_hash=eq.${hash}&select=*`
          );
          if (workers && workers.length > 0) {
            const matched =
              workers.find(
                (w) =>
                  !workerName ||
                  w.full_name.toLowerCase().includes(workerName.toLowerCase()) ||
                  w.phone === workerName
              ) || workers[0];
            await sbFetch(`/rest/v1/workers?id=eq.${matched.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ last_login_at: new Date().toISOString() }),
            }).catch(() => {});
            await logActivity(
              matched.full_name,
              'volunteer',
              'LOGIN',
              `Worker logged in (Booth ${matched.booth_no || '24/2'})`
            );
            return res.status(200).json({
              authenticated: true,
              role: 'volunteer',
              display_name: matched.full_name,
              token: crypto.randomUUID(),
            });
          }
        } catch {}

        const expectedVol = process.env.VOLUNTEER_PASSCODE_HASH || DEFAULT_VOLUNTEER_PASSCODE_HASH;
        if (hash !== expectedVol) {
          return res.status(401).json({ detail: 'Invalid volunteer passcode. Please try again.' });
        }
        const display = workerName || 'Ward Volunteer';
        await logActivity(display, 'volunteer', 'LOGIN', 'Volunteer logged in (shared passcode)');
        return res.status(200).json({
          authenticated: true,
          role: 'volunteer',
          display_name: display,
          token: crypto.randomUUID(),
        });
      }

      const expected = process.env.PORTAL_PASSCODE_HASH || DEFAULT_ADMIN_PASSCODE_HASH;
      if (hash !== expected) {
        return res.status(401).json({ detail: 'Invalid admin passcode. Please try again.' });
      }
      await logActivity('Ward Admin', 'admin', 'LOGIN', 'Ward Admin logged in');
      return res.status(200).json({
        authenticated: true,
        role: 'admin',
        display_name: 'Ward Admin',
        token: crypto.randomUUID(),
      });
    }

    // 1b. Admin Workers & Logs (Admin Only)
    if (pathname === '/api/admin/workers' && req.method === 'GET') {
      if (actorRole !== 'admin') return res.status(403).json({ detail: 'Ward Admin access required.' });
      try {
        const { data } = await sbFetch('/rest/v1/workers?select=id,full_name,phone,booth_no,is_active,last_login_at,created_at&order=id.desc');
        return res.status(200).json({ items: data || [] });
      } catch (err) {
        if (err.message?.includes('schema cache')) {
          return res.status(200).json({ items: [], setup_required: true });
        }
        throw err;
      }
    }

    if (pathname === '/api/admin/workers' && req.method === 'POST') {
      if (actorRole !== 'admin') return res.status(403).json({ detail: 'Ward Admin access required.' });
      const body = req.body || {};
      const full_name = String(body.full_name || '').trim();
      const passcode = String(body.passcode || '').trim();
      if (!full_name || passcode.length < 4) {
        return res.status(400).json({ detail: 'Worker name and passcode (min 4 chars) required.' });
      }
      const passcode_hash = crypto.createHash('sha256').update(passcode).digest('hex');
      const { data } = await sbFetch('/rest/v1/workers', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          full_name,
          phone: String(body.phone || '').trim(),
          booth_no: String(body.booth_no || '24/2').trim() || '24/2',
          passcode_hash,
          is_active: true,
        }),
      });
      await logActivity(actorName, 'admin', 'WORKER_ADDED', `Added volunteer worker: ${full_name}`);
      return res.status(200).json((data && data[0]) || { full_name });
    }

    const workerPatchMatch = pathname.match(/^\/api\/admin\/workers\/(\d+)$/);
    if (workerPatchMatch && req.method === 'PATCH') {
      if (actorRole !== 'admin') return res.status(403).json({ detail: 'Ward Admin access required.' });
      const wid = workerPatchMatch[1];
      const body = req.body || {};
      const patch = {};
      if (typeof body.is_active === 'boolean') patch.is_active = body.is_active;
      if (body.passcode) {
        patch.passcode_hash = crypto.createHash('sha256').update(String(body.passcode).trim()).digest('hex');
      }
      await sbFetch(`/rest/v1/workers?id=eq.${wid}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await logActivity(actorName, 'admin', 'WORKER_UPDATED', `Updated worker #${wid}`);
      return res.status(200).json({ updated: true });
    }

    if (workerPatchMatch && req.method === 'DELETE') {
      if (actorRole !== 'admin') return res.status(403).json({ detail: 'Ward Admin access required.' });
      const wid = workerPatchMatch[1];
      await sbFetch(`/rest/v1/workers?id=eq.${wid}`, { method: 'DELETE' });
      await logActivity(actorName, 'admin', 'WORKER_DELETED', `Removed worker #${wid}`);
      return res.status(200).json({ deleted: true });
    }

    if (pathname === '/api/admin/logs' && req.method === 'GET') {
      if (actorRole !== 'admin') return res.status(403).json({ detail: 'Ward Admin access required.' });
      const limit = Math.min(300, parseInt(urlObj.searchParams.get('limit') || '100', 10));
      try {
        const { data } = await sbFetch(`/rest/v1/activity_logs?select=*&order=created_at.desc&limit=${limit}`);
        return res.status(200).json({ items: data || [] });
      } catch (err) {
        if (err.message?.includes('schema cache')) {
          return res.status(200).json({ items: [], setup_required: true });
        }
        throw err;
      }
    }

    // 2. Health
    if (pathname === '/api/health') {
      const [residents_count, enrolled_faces] = await Promise.all([
        sbCount('residents'),
        sbCount('residents', 'face_enrolled=is.true'),
      ]);
      return res.status(200).json({
        status: 'ok',
        ward: 'Bhimavaram Municipality - Ward No. 24',
        state: 'Andhra Pradesh',
        residents_count,
        enrolled_faces,
      });
    }

    // 3. Stats
    if (pathname === '/api/stats') {
      const [total_residents, enrolled_faces, total_households, voters_linked, total_scans] =
        await Promise.all([
          sbCount('residents'),
          sbCount('residents', 'face_enrolled=is.true'),
          sbCount('households'),
          sbCount('residents', 'epic_id=neq.'),
          sbCount('scan_logs'),
        ]);
      const [b1, b2, b3] = await Promise.all([
        sbCount('residents', 'booth_no=eq.24/1'),
        sbCount('residents', 'booth_no=eq.24/2'),
        sbCount('residents', 'booth_no=eq.24/3'),
      ]);
      const booths = [
        { booth_no: '24/1', count: b1 },
        { booth_no: '24/2', count: b2 },
        { booth_no: '24/3', count: b3 },
      ].filter((b) => b.count > 0);
      return res.status(200).json({
        total_residents,
        enrolled_faces,
        total_households,
        voters_linked,
        total_scans,
        streets: booths.map((b) => ({ name: `Polling Station ${b.booth_no} Area`, count: b.count })),
        booths,
      });
    }

    // 4. Scan Logs
    if (pathname === '/api/scan-logs') {
      const limit = Math.min(100, parseInt(urlObj.searchParams.get('limit') || '15', 10));
      const { data } = await sbFetch(
        `/rest/v1/scan_logs?select=*&order=scanned_at.desc&limit=${limit}`
      );
      return res.status(200).json({ items: data || [] });
    }

    // 5. Residents List / Search
    if (pathname === '/api/residents' && req.method === 'GET') {
      const q = (urlObj.searchParams.get('q') || '').trim();
      const gender = (urlObj.searchParams.get('gender') || '').trim();
      const faceEnrolled = urlObj.searchParams.get('face_enrolled');
      const limit = Math.min(200, Math.max(1, parseInt(urlObj.searchParams.get('limit') || '30', 10)));
      const offset = Math.max(0, parseInt(urlObj.searchParams.get('offset') || '0', 10));

      const params = [
        'select=*',
        'order=id.desc',
        `limit=${limit}`,
        `offset=${offset}`,
      ];

      if (gender) params.push(`gender=ilike.${encodeURIComponent(gender)}`);
      if (faceEnrolled === 'true') params.push('face_enrolled=is.true');
      if (faceEnrolled === 'false') params.push('face_enrolled=is.false');

      if (q) {
        const enc = encodeURIComponent(`*${q}*`);
        const pkey = phoneticKey(q);
        const orParts = [
          `full_name.ilike.${enc}`,
          `telugu_name.ilike.${enc}`,
          `guardian_name.ilike.${enc}`,
          `door_no.ilike.${enc}`,
          `epic_id.ilike.${enc}`,
          `phone.ilike.${enc}`,
          `street_name.ilike.${enc}`,
        ];
        if (pkey) orParts.push(`search_key.ilike.${encodeURIComponent(`*${pkey}*`)}`);
        params.push(`or=(${orParts.join(',')})`);
      }

      const { data, headers } = await sbFetch(`/rest/v1/residents?${params.join('&')}`, {
        headers: { Prefer: 'count=exact' },
      });
      const cr = headers.get('content-range') || '0/0';
      const total = parseInt(cr.split('/')[1] || String((data || []).length), 10);

      return res.status(200).json({
        total: Number.isNaN(total) ? (data || []).length : total,
        items: (data || []).map(formatResident),
      });
    }

    // 6. Resident QR PNG
    const qrMatch = pathname.match(/^\/api\/residents\/(\d+)\/qr$/);
    if (qrMatch && req.method === 'GET') {
      const rid = qrMatch[1];
      const { data } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=*&limit=1`);
      const r = data && data[0];
      if (!r) return res.status(404).json({ detail: 'Resident not found' });
      const payload = JSON.stringify({
        ward: r.ward_no || '24',
        id: r.id,
        epic: r.epic_id || '',
        name: r.full_name,
        door: r.door_no || '',
        booth: r.booth_no || '',
        sl: r.serial_no || '',
      });
      const pngBuffer = await QRCode.toBuffer(payload, { width: 320, margin: 2 });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.status(200).send(pngBuffer);
    }

    // 6b. Resident Aadhaar Upload & Number Save
    const aadhaarMatch = pathname.match(/^\/api\/residents\/(\d+)\/aadhaar$/);
    if (aadhaarMatch && req.method === 'POST') {
      const rid = aadhaarMatch[1];
      const body = req.body || {};
      const digits = String(body.aadhaar_number || '').replace(/\D/g, '');
      if (digits && digits.length !== 12) {
        return res.status(400).json({ detail: 'Aadhaar number must be exactly 12 digits.' });
      }
      const patch = {};
      if (digits) {
        patch.aadhaar_number = digits;
        patch.aadhaar_last4 = digits.slice(-4);
      }

      const { data: existingRows } = await sbFetch(
        `/rest/v1/residents?id=eq.${rid}&select=id,epic_id&limit=1`
      );
      const existing = existingRows && existingRows[0];
      if (!existing) return res.status(404).json({ detail: 'Resident not found' });
      const voterKey = String(existing.epic_id || `ID_${rid}`).trim().toUpperCase().replace(/\//g, '_');

      for (const [field, col] of [
        ['front_base64', 'aadhaar_front_url'],
        ['back_base64', 'aadhaar_back_url'],
      ]) {
        if (body[field]) {
          const b64 = String(body[field]).split(',').pop();
          const buf = Buffer.from(b64, 'base64');
          const side = field.split('_')[0];
          const remotePath = `voters/${voterKey}/aadhaar_${side}.jpg`;
          const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/ward24-photos/${remotePath}`, {
            method: 'POST',
            headers: sbHeaders({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
            body: buf,
          });
          if (!uploadRes.ok) {
            const errTxt = await uploadRes.text();
            return res.status(502).json({ detail: `Aadhaar ${side} upload failed: ${errTxt}` });
          }
          patch[col] = `${SUPABASE_URL}/storage/v1/object/public/ward24-photos/${remotePath}?v=${Date.now()}`;
        }
      }

      if (Object.keys(patch).length > 0) {
        await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
      }
      const { data } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=*&limit=1`);
      const r = data && data[0];
      if (!r) return res.status(404).json({ detail: 'Resident not found' });
      return res.status(200).json({ resident: formatResident(r) });
    }

    // 7. Single Resident Detail & Update
    const idMatch = pathname.match(/^\/api\/residents\/(\d+)$/);
    if (idMatch && req.method === 'GET') {
      const rid = idMatch[1];
      const { data } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=*&limit=1`);
      const r = data && data[0];
      if (!r) return res.status(404).json({ detail: 'Resident not found' });

      let family_members = [];
      if (r.household_id) {
        const fam = await sbFetch(
          `/rest/v1/residents?household_id=eq.${r.household_id}&id=neq.${r.id}&select=*`
        );
        family_members = (fam.data || []).map(formatResident);
      }
      return res.status(200).json({ ...formatResident(r), family_members });
    }

    if (idMatch && req.method === 'PUT') {
      const rid = idMatch[1];
      const body = req.body || {};
      const isVolunteer = actorRole === 'volunteer';
      const allowed = isVolunteer
        ? ['phone', 'aadhaar_number']
        : [
            'full_name',
            'telugu_name',
            'guardian_name',
            'relation_to_head',
            'age',
            'gender',
            'phone',
            'aadhaar_number',
            'epic_id',
            'booth_no',
            'serial_no',
            'polling_station',
            'door_no',
            'street_name',
            'occupation',
            'welfare_schemes',
          ];
      const patch = {};
      for (const k of allowed) {
        if (body[k] !== undefined) patch[k] = body[k];
      }
      if (patch.aadhaar_number !== undefined) {
        const digits = String(patch.aadhaar_number || '').replace(/\D/g, '').slice(0, 12);
        patch.aadhaar_number = digits;
        if (digits.length >= 4) patch.aadhaar_last4 = digits.slice(-4);
      }
      if (patch.epic_id) patch.epic_id = String(patch.epic_id).trim().toUpperCase();
      if (patch.full_name) patch.search_key = phoneticKey(String(patch.full_name));

      await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await logActivity(actorName, actorRole || 'staff', 'RESIDENT_EDITED', `Edited resident #${rid}`);
      const { data } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=*&limit=1`);
      const r = data && data[0];
      if (!r) return res.status(404).json({ detail: 'Resident not found' });
      return res.status(200).json(formatResident(r));
    }

    // 7b. Resident Face Retake / Photo Update (JSON { image_base64 })
    const enrollMatch = pathname.match(/^\/api\/residents\/(\d+)\/enroll-face$/);
    if (enrollMatch && req.method === 'POST') {
      const rid = enrollMatch[1];
      const body = req.body || {};
      let rawB64 = body.image_base64;
      if (!rawB64 && typeof body === 'string') {
        const m = body.match(/name="image_base64"\r\n\r\n([\s\S]*?)\r\n--/);
        if (m) rawB64 = m[1].trim();
      }
      if (!rawB64) {
        return res.status(400).json({ detail: 'No image_base64 provided.' });
      }
      const b64 = String(rawB64).split(',').pop();
      const buf = Buffer.from(b64, 'base64');
      const { data: existingRows } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=id,epic_id&limit=1`);
      const existing = existingRows && existingRows[0];
      if (!existing) return res.status(404).json({ detail: 'Resident not found' });
      const voterKey = String(existing.epic_id || `ID_${rid}`).trim().toUpperCase().replace(/\//g, '_');
      const remotePath = `voters/${voterKey}/face_retake.jpg`;

      const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/ward24-photos/${remotePath}`, {
        method: 'POST',
        headers: sbHeaders({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
        body: buf,
      });
      if (!uploadRes.ok) {
        const errTxt = await uploadRes.text();
        return res.status(502).json({ detail: `Photo upload failed: ${errTxt}` });
      }
      const photoUrl = `${SUPABASE_URL}/storage/v1/object/public/ward24-photos/${remotePath}?v=${Date.now()}`;
      await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
        method: 'PATCH',
        body: JSON.stringify({ photo_url: photoUrl, face_enrolled: true }),
      });
      await logActivity(actorName, actorRole || 'staff', 'FACE_RETAKE', `Updated face photo for ${voterKey}`);
      const { data } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=*&limit=1`);
      return res.status(200).json({ resident: formatResident(data[0]) });
    }

    // 8. QR / EPIC Lookup
    if (pathname === '/api/qr-lookup' && req.method === 'GET') {
      const raw = (urlObj.searchParams.get('code') || '').trim();
      if (!raw) return res.status(400).json({ detail: 'Code is required' });

      let resident = null;
      if (raw.startsWith('{')) {
        try {
          const obj = JSON.parse(raw);
          if (obj.id) {
            const { data } = await sbFetch(`/rest/v1/residents?id=eq.${Number(obj.id)}&limit=1`);
            resident = data && data[0];
          }
          if (!resident && obj.epic) {
            const { data } = await sbFetch(
              `/rest/v1/residents?epic_id=eq.${encodeURIComponent(String(obj.epic).toUpperCase())}&limit=1`
            );
            resident = data && data[0];
          }
        } catch {}
      }

      if (!resident) {
        const upper = raw.toUpperCase();
        if (/^\d+$/.test(raw)) {
          const { data } = await sbFetch(`/rest/v1/residents?id=eq.${raw}&limit=1`);
          resident = data && data[0];
        }
        if (!resident) {
          const { data } = await sbFetch(
            `/rest/v1/residents?epic_id=eq.${encodeURIComponent(upper)}&limit=1`
          );
          resident = data && data[0];
        }
        if (!resident) {
          const m = upper.match(/\b([A-Z]{3}[0-9]{7})\b/);
          if (m) {
            const { data } = await sbFetch(
              `/rest/v1/residents?epic_id=eq.${encodeURIComponent(m[1])}&limit=1`
            );
            resident = data && data[0];
          }
        }
      }

      if (!resident) {
        return res.status(404).json({ detail: 'No Ward 24 resident found for this QR code.' });
      }

      let family_members = [];
      if (resident.household_id) {
        const fam = await sbFetch(
          `/rest/v1/residents?household_id=eq.${resident.household_id}&id=neq.${resident.id}&select=*`
        );
        family_members = (fam.data || []).map(formatResident);
      }
      return res.status(200).json({
        resident: { ...formatResident(resident), family_members },
      });
    }

    // 9. Households
    if (pathname === '/api/households' && req.method === 'GET') {
      const q = (urlObj.searchParams.get('q') || '').trim();
      const limit = Math.min(100, parseInt(urlObj.searchParams.get('limit') || '30', 10));
      const params = [
        'select=*,members:residents(id,full_name,relation_to_head,age,epic_id,phone)',
        'order=door_no.asc',
        `limit=${limit}`,
      ];
      if (q) {
        const enc = encodeURIComponent(`*${q}*`);
        params.push(`or=(door_no.ilike.${enc},household_code.ilike.${enc},street_name.ilike.${enc})`);
      }
      const { data, headers } = await sbFetch(`/rest/v1/households?${params.join('&')}`, {
        headers: { Prefer: 'count=exact' },
      });
      const cr = headers.get('content-range') || '0/0';
      const total = parseInt(cr.split('/')[1] || String((data || []).length), 10);
      return res.status(200).json({ total: Number.isNaN(total) ? 0 : total, items: data || [] });
    }

    // 10. Face Search notice when running serverless without Python OpenCV
    if (pathname === '/api/face-search') {
      return res.status(503).json({
        detail:
          'Live biometric Face Scan requires the Python OpenCV engine (run ./start.sh locally or deploy Dockerfile on Render). Use QR Scanner or Voter ID Lookup right now!',
      });
    }

    return res.status(404).json({ detail: `Route not found: ${pathname}` });
  } catch (err) {
    return res.status(500).json({ detail: err.message || 'Server error' });
  }
};
