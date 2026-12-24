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

let faceCache = null;
let faceCacheAt = 0;

function similarityToConfidencePct(similarity) {
  if (similarity <= 0.15) return 0.0;
  if (similarity < 0.5) {
    const pct = ((similarity - 0.15) / 0.35) * 79.9;
    return Math.round(Math.max(0, Math.min(79.9, pct)) * 10) / 10;
  }
  const pct = 80.0 + ((similarity - 0.5) / 0.3) * 19.9;
  return Math.round(Math.max(80, Math.min(99.9, pct)) * 10) / 10;
}

async function getCachedFaceEmbeddings() {
  const now = Date.now();
  if (faceCache && now - faceCacheAt < 5 * 60 * 1000) {
    return faceCache;
  }
  const rows = [];
  let offset = 0;
  const pageSize = 1000;
  while (true) {
    const { data } = await sbFetch(
      `/rest/v1/residents?face_enrolled=is.true&face_embedding=neq.&select=id,face_embedding&order=id.asc&limit=${pageSize}&offset=${offset}`
    );
    if (!data || data.length === 0) break;
    for (const r of data) {
      if (!r.face_embedding) continue;
      try {
        const arr = JSON.parse(r.face_embedding);
        if (!Array.isArray(arr) || arr.length === 0) continue;
        let norm = 0;
        for (let i = 0; i < arr.length; i++) norm += arr[i] * arr[i];
        norm = Math.sqrt(norm);
        if (norm === 0) continue;
        const vec = new Float32Array(arr.length);
        for (let i = 0; i < arr.length; i++) vec[i] = arr[i] / norm;
        rows.push({ id: r.id, vec });
      } catch {
        // skip malformed embedding
      }
    }
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  faceCache = rows;
  faceCacheAt = now;
  return faceCache;
}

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
  const rawSchemes = Array.isArray(r.welfare_schemes) ? r.welfare_schemes : [];
  let metaCaste = '';
  let metaNote = '';
  let metaTdpId = '';
  let metaTdpCard = '';
  let metaStar = false;
  let metaDone = false;
  let metaTransport = false;
  let metaPref = '';
  let metaPamphlet = false;
  let metaLetter = false;
  const cleanSchemes = [];
  for (const item of rawSchemes) {
    const s = String(item || '');
    if (s.startsWith('__caste:')) metaCaste = s.slice(8);
    else if (s.startsWith('__note:')) metaNote = s.slice(7);
    else if (s.startsWith('__tdp_id:')) metaTdpId = s.slice(9);
    else if (s.startsWith('__tdp_card:')) metaTdpCard = s.slice(11);
    else if (s === '__star:1') metaStar = true;
    else if (s === '__done:1') metaDone = true;
    else if (s === '__transport:1') metaTransport = true;
    else if (s.startsWith('__pref:')) metaPref = s.slice(7);
    else if (s === '__pamphlet:1') metaPamphlet = true;
    else if (s === '__letter:1') metaLetter = true;
    else cleanSchemes.push(item);
  }
  return {
    ...r,
    caste: r.caste || metaCaste || '',
    note: r.note || metaNote || '',
    tdp_member_id: r.tdp_member_id || metaTdpId || '',
    tdp_card_url: r.tdp_card_url || metaTdpCard || '',
    is_starred: r.is_starred ?? metaStar,
    is_done: r.is_done ?? metaDone,
    transport_required: r.transport_required ?? metaTransport,
    preference: r.preference || metaPref || '',
    pamphlet_given: r.pamphlet_given ?? metaPamphlet,
    letter_delivered: r.letter_delivered ?? metaLetter,
    welfare_schemes: cleanSchemes,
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

    if (pathname === '/api/admin/whatsapp-contacts' && req.method === 'GET') {
      if (!actorRole) return res.status(403).json({ detail: 'Portal access required.' });

      function normalizeIndianPhone(raw) {
        let digits = String(raw || '').replace(/\D/g, '');
        if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
        else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
        else if (digits.length > 10) digits = digits.slice(-10);
        if (!/^[6-9]\d{9}$/.test(digits)) return null;
        return { local10: digits, e164: `+91${digits}`, waDigits: `91${digits}` };
      }

      const [p0, p1, p2, consentResult] = await Promise.all([
        sbFetch(
          '/rest/v1/residents?select=id,full_name,telugu_name,phone,epic_id,booth_no,door_no,street_name&phone=neq.&phone=not.is.null&order=full_name.asc&limit=1000&offset=0'
        ),
        sbFetch(
          '/rest/v1/residents?select=id,full_name,telugu_name,phone,epic_id,booth_no,door_no,street_name&phone=neq.&phone=not.is.null&order=full_name.asc&limit=1000&offset=1000'
        ).catch(() => ({ data: [] })),
        sbFetch(
          '/rest/v1/residents?select=id,full_name,telugu_name,phone,epic_id,booth_no,door_no,street_name&phone=neq.&phone=not.is.null&order=full_name.asc&limit=1000&offset=2000'
        ).catch(() => ({ data: [] })),
        sbFetch(
          '/rest/v1/activity_logs?action=eq.WHATSAPP_CONSENT&select=*&order=created_at.desc&limit=1000'
        ).catch(() => ({ data: [] })),
      ]);
      const resResult = { data: [...(p0.data || []), ...(p1.data || []), ...(p2.data || [])] };

      // Latest consent state per normalized +91 phone
      const consentMap = new Map();
      const consentLogs = [];
      for (const row of consentResult.data || []) {
        let parsed = {};
        try {
          parsed = JSON.parse(row.details || '{}');
        } catch {}
        const phoneKey = parsed.e164 || parsed.phone;
        if (phoneKey && !consentMap.has(phoneKey)) {
          consentMap.set(phoneKey, {
            opted_in: parsed.opted_in !== false,
            updated_at: row.created_at,
            updated_by: row.actor_name,
            reason: parsed.reason || '',
          });
        }
        consentLogs.push({
          id: row.id,
          created_at: row.created_at,
          actor_name: row.actor_name,
          full_name: parsed.full_name || '',
          phone: phoneKey || '',
          opted_in: parsed.opted_in !== false,
          reason: parsed.reason || '',
        });
      }

      const seenPhones = new Set();
      const contacts = [];
      let duplicatesRemoved = 0;

      for (const r of resResult.data || []) {
        const norm = normalizeIndianPhone(r.phone);
        if (!norm) continue;
        if (seenPhones.has(norm.e164)) {
          duplicatesRemoved += 1;
          continue;
        }
        seenPhones.add(norm.e164);
        const cState = consentMap.get(norm.e164);
        contacts.push({
          id: r.id,
          full_name: r.full_name || 'Citizen',
          telugu_name: r.telugu_name || '',
          phone_raw: r.phone || '',
          phone_10: norm.local10,
          phone_e164: norm.e164,
          wa_digits: norm.waDigits,
          epic_id: r.epic_id || '',
          booth_no: r.booth_no || '',
          door_no: r.door_no || '',
          street_name: r.street_name || '',
          opted_in: cState ? cState.opted_in : true,
          consent_updated_at: cState?.updated_at || null,
          consent_reason: cState?.reason || '',
        });
      }

      return res.status(200).json({
        total: contacts.length,
        duplicates_removed: duplicatesRemoved,
        items: contacts,
        consent_logs: consentLogs.slice(0, 100),
      });
    }

    if (pathname === '/api/admin/whatsapp-consent' && req.method === 'POST') {
      if (actorRole !== 'admin') return res.status(403).json({ detail: 'Ward Admin access required.' });
      const body = req.body || {};
      const e164 = String(body.phone_e164 || '').trim();
      if (!e164) return res.status(400).json({ detail: 'phone_e164 is required' });
      const optedIn = Boolean(body.opted_in);
      const payload = {
        resident_id: body.resident_id || null,
        full_name: String(body.full_name || '').trim(),
        e164,
        opted_in: optedIn,
        reason: String(body.reason || (optedIn ? 'Admin re-enabled opt-in' : 'Recipient opted out')).trim(),
      };
      await logActivity(actorName || 'Ward Admin', 'admin', 'WHATSAPP_CONSENT', JSON.stringify(payload));
      return res.status(200).json({ ok: true, ...payload });
    }

    if (pathname === '/api/admin/whatsapp-image' && req.method === 'POST') {
      if (!actorRole) return res.status(403).json({ detail: 'Portal access required.' });
      const body = req.body || {};
      if (!body.image_base64) {
        return res.status(400).json({ detail: 'image_base64 is required' });
      }
      const b64 = String(body.image_base64).split(',').pop();
      const buf = Buffer.from(b64, 'base64');
      const remotePath = `greetings/greeting_${Date.now()}.jpg`;
      const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/ward24-photos/${remotePath}`, {
        method: 'POST',
        headers: sbHeaders({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
        body: buf,
      });
      if (!uploadRes.ok) {
        const errTxt = await uploadRes.text();
        return res.status(502).json({ detail: `Image upload failed: ${errTxt}` });
      }
      const image_url = `${SUPABASE_URL}/storage/v1/object/public/ward24-photos/${remotePath}`;
      return res.status(201).json({ ok: true, image_url });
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
      const [total_residents, enrolled_faces, total_households, voters_linked, total_scans, with_phone] =
        await Promise.all([
          sbCount('residents'),
          sbCount('residents', 'face_enrolled=is.true'),
          sbCount('households'),
          sbCount('residents', 'epic_id=neq.'),
          sbCount('scan_logs'),
          sbCount('residents', 'phone=neq.&phone=not.is.null'),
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
        with_phone,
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
      const hasPhone = urlObj.searchParams.get('has_phone');
      const verificationStatus = (urlObj.searchParams.get('verification_status') || '').trim().toLowerCase();
      const limit = Math.min(200, Math.max(1, parseInt(urlObj.searchParams.get('limit') || '30', 10)));
      const offset = Math.max(0, parseInt(urlObj.searchParams.get('offset') || '0', 10));

      const params = [
        'select=*',
        'order=id.desc',
        `limit=${limit}`,
        `offset=${offset}`,
      ];

      const andClauses = [];
      if (gender) params.push(`gender=ilike.${encodeURIComponent(gender)}`);
      if (faceEnrolled === 'true') params.push('face_enrolled=is.true');
      if (faceEnrolled === 'false') params.push('face_enrolled=is.false');
      if (hasPhone === 'true') {
        params.push('phone=neq.');
        params.push('phone=not.is.null');
      } else if (hasPhone === 'false') {
        andClauses.push('or(phone.eq.,phone.is.null)');
      }

      if (verificationStatus === 'verified') {
        andClauses.push(
          'and(phone.neq.,phone.not.is.null,aadhaar_number.neq.,aadhaar_number.not.is.null,aadhaar_front_url.neq.,aadhaar_front_url.not.is.null,aadhaar_back_url.neq.,aadhaar_back_url.not.is.null)'
        );
      } else if (verificationStatus === 'pending') {
        andClauses.push(
          'or(phone.eq.,phone.is.null,aadhaar_number.eq.,aadhaar_number.is.null,aadhaar_front_url.eq.,aadhaar_front_url.is.null,aadhaar_back_url.eq.,aadhaar_back_url.is.null)'
        );
      }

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
        andClauses.push(`or(${orParts.join(',')})`);
      }

      if (andClauses.length > 0) {
        params.push(`and=(${andClauses.join(',')})`);
      }

      const { data, headers } = await sbFetch(`/rest/v1/residents?${params.join('&')}`, {
        headers: { Prefer: 'count=exact' },
      });
      const cr = headers.get('content-range') || '0/0';
      const total = parseInt(cr.split('/')[1] || String((data || []).length), 10);

      return res.status(200).json({
        total: Number.isNaN(total) ? (data || []).length : total,
        items: (data || []).map((row) => {
          const formatted = formatResident(row);
          delete formatted.face_embedding;
          return formatted;
        }),
      });
    }

    if (pathname === '/api/residents' && req.method === 'POST') {
      if (actorRole === 'volunteer') {
        return res.status(403).json({ detail: 'Only Ward Admin can create new residents.' });
      }
      const body = req.body || {};
      const fullName = String(body.full_name || '').trim();
      if (!fullName) return res.status(400).json({ detail: 'full_name is required' });
      const { data: maxRes } = await sbFetch('/rest/v1/residents?select=id&order=id.desc&limit=1');
      const nextId = (Number(maxRes?.[0]?.id) || 0) + 1;
      const digits = String(body.aadhaar_number || '').replace(/\D/g, '').slice(0, 12);
      const record = {
        id: nextId,
        full_name: fullName,
        telugu_name: String(body.telugu_name || '').trim(),
        guardian_name: String(body.guardian_name || '').trim(),
        relation_to_head: String(body.relation_to_head || '').trim(),
        search_key: phoneticKey(fullName),
        age: body.age ? parseInt(body.age, 10) : null,
        gender: String(body.gender || 'Male').trim(),
        phone: String(body.phone || '').trim(),
        aadhaar_number: digits,
        aadhaar_last4: digits.length >= 4 ? digits.slice(-4) : String(body.aadhaar_last4 || '').slice(-4),
        epic_id: String(body.epic_id || '').trim().toUpperCase(),
        booth_no: String(body.booth_no || '').trim(),
        serial_no: String(body.serial_no || '').trim(),
        polling_station: String(body.polling_station || '').trim(),
        door_no: String(body.door_no || '').trim(),
        street_name: String(body.street_name || '').trim(),
        ward_no: '24',
        occupation: String(body.occupation || '').trim(),
        caste: String(body.caste || '').trim(),
        note: String(body.note || '').trim(),
        tdp_member_id: String(body.tdp_member_id || '').trim(),
        welfare_schemes: Array.isArray(body.welfare_schemes) ? body.welfare_schemes : [],
      };
      const created = await sbFetch('/rest/v1/residents', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(record),
      });
      const r = created?.data?.[0];
      await logActivity(actorName, actorRole || 'admin', 'RESIDENT_CREATED', `Added resident ${fullName}`);
      return res.status(201).json(formatResident(r));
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

      const uploads = [];
      for (const [field, col] of [
        ['front_base64', 'aadhaar_front_url'],
        ['back_base64', 'aadhaar_back_url'],
      ]) {
        if (body[field]) {
          const b64 = String(body[field]).split(',').pop();
          const buf = Buffer.from(b64, 'base64');
          const side = field.split('_')[0];
          const remotePath = `voters/${voterKey}/aadhaar_${side}.jpg`;
          uploads.push(
            fetch(`${SUPABASE_URL}/storage/v1/object/ward24-photos/${remotePath}`, {
              method: 'POST',
              headers: sbHeaders({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
              body: buf,
            }).then(async (uploadRes) => {
              if (!uploadRes.ok) {
                const errTxt = await uploadRes.text();
                throw new Error(`Aadhaar ${side} upload failed: ${errTxt}`);
              }
              patch[col] = `${SUPABASE_URL}/storage/v1/object/public/ward24-photos/${remotePath}?v=${Date.now()}`;
            })
          );
        }
      }
      if (uploads.length > 0) await Promise.all(uploads);

      let updatedRow = null;
      if (Object.keys(patch).length > 0) {
        const { data } = await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(patch),
        });
        updatedRow = data && data[0];
      }
      if (!updatedRow) {
        const { data } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=*&limit=1`);
        updatedRow = data && data[0];
      }
      if (!updatedRow) return res.status(404).json({ detail: 'Resident not found' });
      return res.status(200).json({ resident: formatResident(updatedRow) });
    }

    // 7. Single Resident Detail & Update
    const idMatch = pathname.match(/^\/api\/residents\/(\d+)$/);
    if (idMatch && req.method === 'GET') {
      const rid = idMatch[1];
      const { data } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=*&limit=1`);
      const r = data && data[0];
      if (!r) return res.status(404).json({ detail: 'Resident not found' });

      const orFilter = r.epic_id
        ? `or=(resident_id.eq.${r.id},epic_id.eq.${encodeURIComponent(String(r.epic_id).trim().toUpperCase())})`
        : `resident_id=eq.${r.id}`;

      const [fam, healthRes] = await Promise.all([
        r.household_id
          ? sbFetch(`/rest/v1/residents?household_id=eq.${r.household_id}&id=neq.${r.id}&select=*`)
          : Promise.resolve({ data: [] }),
        sbFetch(`/rest/v1/health_services?${orFilter}&select=*&order=created_at.desc&limit=50`).catch(() => ({
          data: [],
        })),
      ]);
      const family_members = (fam.data || []).map(formatResident);
      const health_history = healthRes?.data || [];
      return res.status(200).json({ ...formatResident(r), family_members, health_history });
    }

    if (idMatch && req.method === 'PUT') {
      const rid = idMatch[1];
      const body = req.body || {};
      const isVolunteer = actorRole === 'volunteer';
      const voterFlagKeys = [
        'is_starred',
        'is_done',
        'transport_required',
        'preference',
        'pamphlet_given',
        'letter_delivered',
      ];
      const allowed = isVolunteer
        ? ['phone', 'aadhaar_number', 'caste', 'note', 'tdp_member_id', ...voterFlagKeys]
        : [
            'full_name',
            'telugu_name',
            'guardian_name',
            'relation_to_head',
            'age',
            'gender',
            'phone',
            'aadhaar_number',
            'caste',
            'note',
            'tdp_member_id',
            'epic_id',
            'booth_no',
            'serial_no',
            'polling_station',
            'door_no',
            'street_name',
            'occupation',
            'welfare_schemes',
            ...voterFlagKeys,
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

      // Support combined Aadhaar Front/Back & TDP Card photo upload inside PUT in parallel
      if (body.front_base64 || body.back_base64 || body.tdp_card_base64) {
        let epicForKey = patch.epic_id || body.epic_id;
        if (!epicForKey) {
          const { data: ex } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=epic_id&limit=1`);
          epicForKey = ex?.[0]?.epic_id;
        }
        const voterKey = String(epicForKey || `ID_${rid}`).trim().toUpperCase().replace(/\//g, '_');
        const uploads = [];
        for (const [field, col, filePrefix] of [
          ['front_base64', 'aadhaar_front_url', 'aadhaar_front'],
          ['back_base64', 'aadhaar_back_url', 'aadhaar_back'],
          ['tdp_card_base64', 'tdp_card_url', 'tdp_card'],
        ]) {
          if (body[field]) {
            const b64 = String(body[field]).split(',').pop();
            const buf = Buffer.from(b64, 'base64');
            const remotePath = `voters/${voterKey}/${filePrefix}.jpg`;
            uploads.push(
              fetch(`${SUPABASE_URL}/storage/v1/object/ward24-photos/${remotePath}`, {
                method: 'POST',
                headers: sbHeaders({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
                body: buf,
              }).then(async (uploadRes) => {
                if (!uploadRes.ok) {
                  const errTxt = await uploadRes.text();
                  throw new Error(`${filePrefix} upload failed: ${errTxt}`);
                }
                patch[col] = `${SUPABASE_URL}/storage/v1/object/public/ward24-photos/${remotePath}?v=${Date.now()}`;
              })
            );
          }
        }
        await Promise.all(uploads);
      }

      async function applyResidentPatch() {
        const hasFlagUpdate = voterFlagKeys.some((k) => patch[k] !== undefined);
        const packMetaIntoSchemes = async (targetPatch) => {
          const { data: ex } = await sbFetch(`/rest/v1/residents?id=eq.${rid}&select=welfare_schemes&limit=1`);
          const existingRaw = Array.isArray(ex?.[0]?.welfare_schemes) ? ex[0].welfare_schemes : [];
          const prevFormatted = formatResident({ welfare_schemes: existingRaw });
          const baseSchemes = Array.isArray(targetPatch.welfare_schemes)
            ? targetPatch.welfare_schemes.filter((s) => !String(s).startsWith('__'))
            : prevFormatted.welfare_schemes;

          const finalCaste = targetPatch.caste !== undefined ? String(targetPatch.caste).trim() : prevFormatted.caste;
          const finalNote = targetPatch.note !== undefined ? String(targetPatch.note).trim() : prevFormatted.note;
          const finalTdpId = targetPatch.tdp_member_id !== undefined ? String(targetPatch.tdp_member_id).trim() : prevFormatted.tdp_member_id;
          const finalTdpCard = targetPatch.tdp_card_url !== undefined ? String(targetPatch.tdp_card_url).trim() : prevFormatted.tdp_card_url;
          const finalStar = targetPatch.is_starred !== undefined ? Boolean(targetPatch.is_starred) : prevFormatted.is_starred;
          const finalDone = targetPatch.is_done !== undefined ? Boolean(targetPatch.is_done) : prevFormatted.is_done;
          const finalTransport = targetPatch.transport_required !== undefined ? Boolean(targetPatch.transport_required) : prevFormatted.transport_required;
          const finalPref = targetPatch.preference !== undefined ? String(targetPatch.preference || '') : prevFormatted.preference;
          const finalPamphlet = targetPatch.pamphlet_given !== undefined ? Boolean(targetPatch.pamphlet_given) : prevFormatted.pamphlet_given;
          const finalLetter = targetPatch.letter_delivered !== undefined ? Boolean(targetPatch.letter_delivered) : prevFormatted.letter_delivered;

          const packed = [...baseSchemes];
          if (finalCaste) packed.push(`__caste:${finalCaste}`);
          if (finalNote) packed.push(`__note:${finalNote}`);
          if (finalTdpId) packed.push(`__tdp_id:${finalTdpId}`);
          if (finalTdpCard) packed.push(`__tdp_card:${finalTdpCard}`);
          if (finalStar) packed.push('__star:1');
          if (finalDone) packed.push('__done:1');
          if (finalTransport) packed.push('__transport:1');
          if (finalPref) packed.push(`__pref:${finalPref}`);
          if (finalPamphlet) packed.push('__pamphlet:1');
          if (finalLetter) packed.push('__letter:1');
          return packed;
        };

        if (Object.keys(patch).length === 0) {
          return sbFetch(`/rest/v1/residents?id=eq.${rid}&select=*&limit=1`);
        }

        if (hasFlagUpdate) {
          const cleanPatch = { ...patch };
          for (const k of voterFlagKeys) delete cleanPatch[k];
          cleanPatch.welfare_schemes = await packMetaIntoSchemes(patch);
          try {
            return await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
              method: 'PATCH',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify(cleanPatch),
            });
          } catch (err) {
            delete cleanPatch.caste;
            delete cleanPatch.note;
            delete cleanPatch.tdp_member_id;
            delete cleanPatch.tdp_card_url;
            return await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
              method: 'PATCH',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify(cleanPatch),
            });
          }
        }

        try {
          return await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(patch),
          });
        } catch (err) {
          const msg = String(err?.message || '').toLowerCase();
          if (
            (patch.caste !== undefined ||
              patch.note !== undefined ||
              patch.tdp_member_id !== undefined ||
              patch.tdp_card_url !== undefined) &&
            (msg.includes('caste') ||
              msg.includes('note') ||
              msg.includes('tdp_') ||
              msg.includes('schema cache'))
          ) {
            const fallbackPatch = { ...patch };
            fallbackPatch.welfare_schemes = await packMetaIntoSchemes(patch);
            delete fallbackPatch.caste;
            delete fallbackPatch.note;
            delete fallbackPatch.tdp_member_id;
            delete fallbackPatch.tdp_card_url;

            return await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
              method: 'PATCH',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify(fallbackPatch),
            });
          }
          throw err;
        }
      }

      const [patchRes] = await Promise.all([
        applyResidentPatch(),
        logActivity(actorName, actorRole || 'staff', 'RESIDENT_EDITED', `Edited resident #${rid}`),
      ]);
      const r = patchRes?.data?.[0];
      if (!r) return res.status(404).json({ detail: 'Resident not found' });
      return res.status(200).json(formatResident(r));
    }

    if (idMatch && req.method === 'DELETE') {
      if (actorRole === 'volunteer') {
        return res.status(403).json({ detail: 'Only Ward Admin can delete residents.' });
      }
      const rid = idMatch[1];
      await sbFetch(`/rest/v1/residents?id=eq.${rid}`, { method: 'DELETE' });
      await logActivity(actorName, actorRole || 'admin', 'RESIDENT_DELETED', `Deleted resident #${rid}`);
      return res.status(200).json({ ok: true });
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
      const patch = { photo_url: photoUrl, face_enrolled: true };
      if (Array.isArray(body.face_embedding) && body.face_embedding.length > 0) {
        patch.face_embedding = JSON.stringify(body.face_embedding);
      }
      await sbFetch(`/rest/v1/residents?id=eq.${rid}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      faceCache = null;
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

    if (pathname === '/api/households' && req.method === 'POST') {
      if (actorRole === 'volunteer') {
        return res.status(403).json({ detail: 'Only Ward Admin can create households.' });
      }
      const body = req.body || {};
      const doorNo = String(body.door_no || '').trim();
      if (!doorNo) return res.status(400).json({ detail: 'door_no is required' });
      const { data: maxHh } = await sbFetch('/rest/v1/households?select=id&order=id.desc&limit=1');
      const nextHhId = (Number(maxHh?.[0]?.id) || 0) + 1;
      const record = {
        id: nextHhId,
        household_code: String(body.household_code || `BVRM-W24-${Date.now()}`).trim(),
        door_no: doorNo,
        street_name: String(body.street_name || '').trim(),
        locality: String(body.locality || 'Bhimavaram Ward 24').trim(),
        ward_no: '24',
        ration_card_no: String(body.ration_card_no || '').trim(),
        ration_card_type: String(body.ration_card_type || '').trim(),
        welfare_schemes: Array.isArray(body.welfare_schemes) ? body.welfare_schemes : [],
        notes: String(body.notes || '').trim(),
      };
      const created = await sbFetch('/rest/v1/households', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(record),
      });
      await logActivity(actorName, actorRole || 'admin', 'HOUSEHOLD_CREATED', `Added household ${doorNo}`);
      return res.status(201).json(created?.data?.[0] || record);
    }

    // 9b. Ward Alerts & Health Services (dedicated tables with activity_logs fallback)
    if (pathname === '/api/ward-alerts' && req.method === 'GET') {
      try {
        const [alertsRes, healthRes] = await Promise.all([
          sbFetch('/rest/v1/ward_alerts?select=*&order=created_at.desc&limit=50'),
          sbFetch('/rest/v1/health_services?select=*&order=created_at.desc&limit=200'),
        ]);
        return res.status(200).json({
          alerts: alertsRes.data || [],
          health_requests: healthRes.data || [],
        });
      } catch {
        const { data } = await sbFetch(
          '/rest/v1/activity_logs?action=in.(WARD_ALERT,HEALTH_REQUEST)&order=created_at.desc&limit=100'
        );
        const alerts = [];
        const health_requests = [];
        for (const row of data || []) {
          let parsed = {};
          try {
            parsed = JSON.parse(row.details || '{}');
          } catch {
            parsed = { message: row.details || '' };
          }
          const item = {
            id: row.id,
            created_at: row.created_at,
            actor_name: row.actor_name,
            ...parsed,
          };
          if (row.action === 'WARD_ALERT') alerts.push(item);
          else if (row.action === 'HEALTH_REQUEST') health_requests.push(item);
        }
        return res.status(200).json({ alerts, health_requests });
      }
    }

    if (pathname === '/api/ward-alerts' && req.method === 'POST') {
      const body = req.body || {};
      const title = String(body.title || '').trim();
      const message = String(body.message || '').trim();
      if (!title || !message) {
        return res.status(400).json({ detail: 'Alert title and message are required.' });
      }
      const payload = {
        title,
        message,
        category: String(body.category || 'Urgent'),
        booth_no: String(body.booth_no || 'All Booths'),
        actor_name: actorName || 'Ward Admin',
      };
      try {
        const { data } = await sbFetch('/rest/v1/ward_alerts', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(payload),
        });
        return res.status(201).json({ ok: true, item: data?.[0] || payload });
      } catch {
        const { data } = await sbFetch('/rest/v1/activity_logs', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            actor_name: actorName || 'Ward Admin',
            actor_role: actorRole || 'admin',
            action: 'WARD_ALERT',
            details: JSON.stringify(payload),
          }),
        });
        return res.status(201).json({ ok: true, item: data?.[0] || payload });
      }
    }

    const alertDelMatch = pathname.match(/^\/api\/ward-alerts\/(\d+)$/);
    if (alertDelMatch && req.method === 'DELETE') {
      const aid = alertDelMatch[1];
      try {
        await sbFetch(`/rest/v1/ward_alerts?id=eq.${aid}`, { method: 'DELETE' });
      } catch {
        await sbFetch(`/rest/v1/activity_logs?id=eq.${aid}`, { method: 'DELETE' });
      }
      return res.status(200).json({ ok: true });
    }

    if (pathname === '/api/health-requests' && req.method === 'POST') {
      const body = req.body || {};
      const citizen_name = String(body.citizen_name || '').trim();
      const service_type = String(body.service_type || 'Medical Camp / Checkup').trim();
      if (!citizen_name) {
        return res.status(400).json({ detail: 'Citizen name is required.' });
      }
      let notesStr = String(body.notes || '').trim();
      if (body.prescription_image_base64) {
        const voterKey = String(body.epic_id || body.resident_id || Date.now()).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
        const b64 = String(body.prescription_image_base64).split(',').pop();
        const buf = Buffer.from(b64, 'base64');
        const remotePath = `prescriptions/${voterKey}_${Date.now()}.jpg`;
        const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/ward24-photos/${remotePath}`, {
          method: 'POST',
          headers: sbHeaders({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
          body: buf,
        });
        if (!uploadRes.ok) {
          const errTxt = await uploadRes.text();
          return res.status(502).json({ detail: `Prescription upload failed: ${errTxt}` });
        }
        const rxUrl = `${SUPABASE_URL}/storage/v1/object/public/ward24-photos/${remotePath}?v=${Date.now()}`;
        let parsedNotes = {};
        try {
          parsedNotes = notesStr.startsWith('{') ? JSON.parse(notesStr) : { problems: notesStr };
        } catch {
          parsedNotes = { problems: notesStr };
        }
        parsedNotes.prescription_url = rxUrl;
        notesStr = JSON.stringify(parsedNotes);
      }

      const payload = {
        resident_id: body.resident_id ? Number(body.resident_id) : null,
        citizen_name,
        epic_id: String(body.epic_id || '').trim().toUpperCase(),
        phone: String(body.phone || '').trim(),
        service_type,
        notes: notesStr,
        prescription: String(body.prescription || '').trim(),
        status: body.status === 'completed' ? 'completed' : 'pending',
        actor_name: actorName || 'Portal User',
      };
      try {
        const { data } = await sbFetch('/rest/v1/health_services', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(payload),
        });
        return res.status(201).json({ ok: true, item: data?.[0] || payload });
      } catch {
        const { data } = await sbFetch('/rest/v1/activity_logs', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            actor_name: actorName || 'Portal User',
            actor_role: actorRole || 'staff',
            action: 'HEALTH_REQUEST',
            details: JSON.stringify(payload),
          }),
        });
        return res.status(201).json({ ok: true, item: data?.[0] || payload });
      }
    }

    const healthPatchMatch = pathname.match(/^\/api\/health-requests\/(\d+)$/);
    if (healthPatchMatch && req.method === 'PATCH') {
      const hid = healthPatchMatch[1];
      const body = req.body || {};
      const patch = { updated_at: new Date().toISOString() };
      if (body.status !== undefined) {
        patch.status = body.status === 'completed' ? 'completed' : 'pending';
      }
      if (body.notes !== undefined) {
        patch.notes = String(body.notes || '').trim();
      }
      if (body.prescription !== undefined) {
        patch.prescription = String(body.prescription || '').trim();
      }
      if (body.prescription_image_base64) {
        const b64 = String(body.prescription_image_base64).split(',').pop();
        const buf = Buffer.from(b64, 'base64');
        const remotePath = `prescriptions/rec_${hid}_${Date.now()}.jpg`;
        const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/ward24-photos/${remotePath}`, {
          method: 'POST',
          headers: sbHeaders({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }),
          body: buf,
        });
        if (!uploadRes.ok) {
          const errTxt = await uploadRes.text();
          return res.status(502).json({ detail: `Prescription upload failed: ${errTxt}` });
        }
        const rxUrl = `${SUPABASE_URL}/storage/v1/object/public/ward24-photos/${remotePath}?v=${Date.now()}`;
        const baseNotes = patch.notes !== undefined ? patch.notes : '';
        let parsedNotes = {};
        try {
          parsedNotes = baseNotes.startsWith('{') ? JSON.parse(baseNotes) : { problems: baseNotes };
        } catch {
          parsedNotes = { problems: baseNotes };
        }
        parsedNotes.prescription_url = rxUrl;
        patch.notes = JSON.stringify(parsedNotes);
      }
      try {
        const { data } = await sbFetch(`/rest/v1/health_services?id=eq.${hid}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(patch),
        });
        const row = data && data[0];
        if (row) {
          return res.status(200).json({
            ok: true,
            status: row.status || 'pending',
            notes: row.notes || '',
            prescription: row.prescription || '',
          });
        }
      } catch {
        // fallback to activity_logs
      }

      const { data: rows } = await sbFetch(`/rest/v1/activity_logs?id=eq.${hid}&select=*&limit=1`);
      const row = rows && rows[0];
      if (!row) return res.status(404).json({ detail: 'Health request not found' });
      let parsed = {};
      try {
        parsed = JSON.parse(row.details || '{}');
      } catch {}
      if (patch.status !== undefined) parsed.status = patch.status;
      if (patch.notes !== undefined) parsed.notes = patch.notes;
      if (patch.prescription !== undefined) parsed.prescription = patch.prescription;
      await sbFetch(`/rest/v1/activity_logs?id=eq.${hid}`, {
        method: 'PATCH',
        body: JSON.stringify({ details: JSON.stringify(parsed) }),
      });
      return res.status(200).json({
        ok: true,
        status: parsed.status || 'pending',
        notes: parsed.notes || '',
        prescription: parsed.prescription || '',
      });
    }

    // 10. Serverless Biometric Face Search using 128-d SFace embedding from browser
    if (pathname === '/api/face-search' && req.method === 'POST') {
      const body = req.body || {};
      const emb = body.embedding;
      const scanType = String(body.scan_type || 'webcam');
      const minConfidence = Number(body.min_confidence ?? 70);
      const threshold = Number(body.threshold ?? 0.42);

      if (!Array.isArray(emb) || emb.length === 0) {
        return res.status(400).json({
          detail: 'Face embedding missing. Please capture or upload a clear face photo.',
        });
      }

      let qNorm = 0;
      for (let i = 0; i < emb.length; i++) qNorm += emb[i] * emb[i];
      qNorm = Math.sqrt(qNorm);
      if (qNorm === 0) {
        return res.status(400).json({ detail: 'Invalid face embedding.' });
      }
      const qVec = new Float32Array(emb.length);
      for (let i = 0; i < emb.length; i++) qVec[i] = emb[i] / qNorm;

      const candidates = await getCachedFaceEmbeddings();
      const scores = [];
      for (const c of candidates) {
        if (c.vec.length !== qVec.length) continue;
        let dot = 0;
        for (let i = 0; i < qVec.length; i++) dot += qVec[i] * c.vec[i];
        scores.push({ id: c.id, sim: dot });
      }
      scores.sort((a, b) => b.sim - a.sim);

      let matches = [];
      if (scores.length > 0) {
        for (const s of scores.slice(0, 5)) {
          const conf = similarityToConfidencePct(s.sim);
          if (s.sim >= threshold && conf >= minConfidence) {
            matches.push({ resident_id: s.id, similarity: Math.round(s.sim * 10000) / 10000, confidence: conf });
          }
        }
      }

      let enriched = [];
      if (matches.length > 0) {
        const idsParam = matches.map((m) => m.resident_id).join(',');
        const { data: matchedRows } = await sbFetch(
          `/rest/v1/residents?id=in.(${idsParam})&select=*`
        );
        const byId = {};
        for (const r of matchedRows || []) byId[r.id] = r;
        enriched = matches
          .filter((m) => byId[m.resident_id])
          .map((m) => ({
            resident: formatResident(byId[m.resident_id]),
            similarity: m.similarity,
            confidence: m.confidence,
          }));
      }

      try {
        await sbFetch('/rest/v1/scan_logs', {
          method: 'POST',
          body: JSON.stringify({
            id: Date.now(),
            matched_resident_id: enriched[0]?.resident?.id || null,
            confidence: enriched[0]?.confidence || 0,
            scan_type: scanType,
            status: enriched.length > 0 ? 'matched' : 'no_match',
          }),
        });
      } catch {
        // non-fatal if scan_logs insert fails
      }

      return res.status(200).json({
        face_detected: true,
        faces: [{ detection_score: 1 }],
        matches: enriched,
        message:
          enriched.length > 0
            ? `Matched ${enriched[0].resident.full_name} (${enriched[0].confidence}%)`
            : `No resident matched >= ${minConfidence}% confidence. Please enter Voter ID below.`,
      });
    }

    return res.status(404).json({ detail: `Route not found: ${pathname}` });
  } catch (err) {
    return res.status(500).json({ detail: err.message || 'Server error' });
  }
};
