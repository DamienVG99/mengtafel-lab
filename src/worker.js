import { signToken, verifyToken, hashPin, verifyPin, safeEqual } from './auth.js';
import { evaluateChecks, sanitizeCheck } from '../public/js/checks.js';
import { SONGS, DEFAULT_SONG, songName } from '../public/js/songs/index.js';

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const COOKIE = 'mt_session';
const MAX_STEM_BYTES = 95 * 1024 * 1024;
const MAX_STATE_BYTES = 200 * 1024;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const int = v => {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) throw new HttpError(400, 'Ongeldig nummer');
  return n;
};
const parse = (s, fallback) => {
  try { return s ? JSON.parse(s) : fallback; } catch { return fallback; }
};

const first = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).first();
const all = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;
const run = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).run();

// ---------- router ----------
const routes = [];
function route(method, pattern, role, handler) {
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$');
  routes.push({ method, re, role, handler });
}

function cookie(token, maxAge, secure) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

async function getSession(req, env) {
  const raw = req.headers.get('cookie') || '';
  const m = raw.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? verifyToken(m[1], env.SESSION_SECRET) : null;
}

async function readJson(req) {
  try { return await req.json(); } catch { throw new HttpError(400, 'Ongeldige gegevens'); }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      if (!env.SESSION_SECRET) throw new HttpError(500, 'SESSION_SECRET is niet ingesteld op de worker');
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = url.pathname.match(r.re);
        if (!m) continue;
        const session = await getSession(req, env);
        const c = { req, env, url, params: m.groups || {}, session, body: () => readJson(req), secure: url.protocol === 'https:' };
        if (url.pathname.includes('/stems') && !env.STEMS) throw new HttpError(503, 'Audio-opslag (R2) is nog niet ingeschakeld voor deze worker');
        if (r.role === 'teacher' && session?.role !== 'teacher') throw new HttpError(401, 'Log in als docent');
        if (r.role === 'any' && !session) throw new HttpError(401, 'Je bent niet (meer) ingelogd');
        if (r.role === 'student' || (r.role === 'any' && session.role === 'student')) {
          if (session?.role !== 'student') throw new HttpError(401, 'Log in als leerling');
          c.student = await first(env,
            `SELECT s.*, c.name AS class_name, c.active AS class_active FROM students s JOIN classes c ON c.id = s.class_id WHERE s.id = ?`,
            session.sid);
          if (!c.student) throw new HttpError(401, 'Je account bestaat niet meer. Log opnieuw in.');
          if (!c.student.class_active) throw new HttpError(403, 'Deze klas is gesloten door de docent.');
        }
        return await r.handler(c);
      }
      throw new HttpError(404, 'Niet gevonden');
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Er ging iets mis op de server' }, 500);
    }
  },
};

// ---------- inloggen ----------
route('POST', '/api/teacher/login', null, async c => {
  const { password } = await c.body();
  if (!c.env.TEACHER_PASSWORD) throw new HttpError(500, 'TEACHER_PASSWORD is niet ingesteld op de worker');
  if (!password || !(await safeEqual(password, c.env.TEACHER_PASSWORD))) {
    await new Promise(r => setTimeout(r, 600));
    throw new HttpError(401, 'Onjuist wachtwoord');
  }
  const maxAge = 12 * 3600;
  const token = await signToken({ role: 'teacher', exp: Math.floor(Date.now() / 1000) + maxAge }, c.env.SESSION_SECRET);
  return json({ ok: true }, 200, { 'set-cookie': cookie(token, maxAge, c.secure) });
});

route('POST', '/api/student/login', null, async c => {
  const b = await c.body();
  const code = String(b.code || '').trim().toUpperCase();
  const name = String(b.name || '').trim().replace(/\s+/g, ' ');
  const pin = String(b.pin || '').trim();
  if (name.length < 2 || name.length > 40) throw new HttpError(400, 'Vul je naam in (2 tot 40 tekens)');
  if (!/^\d{4}$/.test(pin)) throw new HttpError(400, 'Je pincode bestaat uit 4 cijfers');
  const cls = await first(c.env, 'SELECT * FROM classes WHERE code = ?', code);
  if (!cls) throw new HttpError(404, 'Deze klascode bestaat niet');
  if (!cls.active) throw new HttpError(403, 'Deze klas is gesloten door de docent');
  const key = name.toLowerCase();
  let st = await first(c.env, 'SELECT * FROM students WHERE class_id = ? AND name_key = ?', cls.id, key);
  if (st) {
    if (!st.pin_hash) {
      await run(c.env, 'UPDATE students SET pin_hash = ? WHERE id = ?', await hashPin(pin), st.id);
    } else if (!(await verifyPin(pin, st.pin_hash))) {
      await new Promise(r => setTimeout(r, 600));
      throw new HttpError(401, 'Pincode klopt niet. Vraag je docent om je pincode te resetten.');
    }
  } else {
    const res = await run(c.env, 'INSERT INTO students (class_id, name, name_key, pin_hash) VALUES (?, ?, ?, ?)', cls.id, name, key, await hashPin(pin));
    st = { id: res.meta.last_row_id };
  }
  await run(c.env, "UPDATE students SET last_seen = datetime('now') WHERE id = ?", st.id);
  const maxAge = 30 * 24 * 3600;
  const token = await signToken({ role: 'student', sid: st.id, cid: cls.id, exp: Math.floor(Date.now() / 1000) + maxAge }, c.env.SESSION_SECRET);
  return json({ ok: true }, 200, { 'set-cookie': cookie(token, maxAge, c.secure) });
});

route('POST', '/api/logout', null, async c => json({ ok: true }, 200, { 'set-cookie': cookie('', 0, c.secure) }));

route('GET', '/api/me', 'any', async c => {
  if (c.session.role === 'teacher') return json({ role: 'teacher' });
  return json({ role: 'student', name: c.student.name, className: c.student.class_name });
});

// ---------- opdrachten laden ----------
async function loadAssignment(env, id) {
  const a = await first(env, 'SELECT * FROM assignments WHERE id = ?', id);
  if (!a) throw new HttpError(404, 'Opdracht niet gevonden');
  const song = SONGS[a.demo_song] ? a.demo_song : DEFAULT_SONG;
  let multitrack = { id: null, demo: true, song, name: songName(song), artist: '', stems: [] };
  if (a.multitrack_id) {
    const mt = await first(env, 'SELECT * FROM multitracks WHERE id = ?', a.multitrack_id);
    const stems = await all(env, 'SELECT id, channel, name, size, content_type FROM stems WHERE multitrack_id = ? ORDER BY channel', a.multitrack_id);
    multitrack = { id: mt.id, demo: false, name: mt.name, artist: mt.artist || '', stems };
  }
  return {
    id: a.id,
    title: a.title,
    description: a.description || '',
    multitrack,
    checks: parse(a.checks, []),
    show_feedback: !!a.show_feedback,
    start_fader: a.start_fader,
    start_state: parse(a.start_state, null),
  };
}

function mixOut(m) {
  if (!m) return null;
  return {
    id: m.id,
    state: parse(m.state, null),
    metrics: parse(m.metrics, null),
    results: parse(m.results, []),
    score: m.score,
    max_score: m.max_score,
    status: m.status,
    time_spent: m.time_spent,
    feedback: m.feedback,
    grade: m.grade,
    updated_at: m.updated_at,
    submitted_at: m.submitted_at,
  };
}

async function assertStudentAssignment(c, aid) {
  const ok = await first(c.env, 'SELECT 1 AS ok FROM class_assignments WHERE class_id = ? AND assignment_id = ?', c.student.class_id, aid);
  if (!ok) throw new HttpError(403, 'Deze opdracht hoort niet bij jouw klas');
}

route('GET', '/api/student/assignments', 'student', async c => {
  const rows = await all(c.env,
    `SELECT a.id, a.title, a.description, a.show_feedback, a.checks, a.multitrack_id, a.lesson_id,
            l.title AS lesson_title, l.description AS lesson_description,
            m.status, m.score, m.max_score, m.feedback, m.grade, m.updated_at, m.time_spent
       FROM class_assignments ca
       JOIN assignments a ON a.id = ca.assignment_id
       LEFT JOIN lessons l ON l.id = a.lesson_id
       LEFT JOIN mixes m ON m.assignment_id = a.id AND m.student_id = ?
      WHERE ca.class_id = ?
      ORDER BY l.id IS NULL, l.position, l.id, a.position, a.id`, c.student.id, c.student.class_id);
  return json({
    student: { name: c.student.name, className: c.student.class_name },
    assignments: rows.map(r => ({
      id: r.id,
      title: r.title,
      description: r.description,
      lesson_id: r.lesson_id,
      lesson_title: r.lesson_title,
      lesson_description: r.lesson_description,
      show_feedback: !!r.show_feedback,
      status: r.status || 'nieuw',
      score: r.show_feedback ? r.score ?? 0 : null,
      max_score: r.show_feedback ? parse(r.checks, []).length : null,
      feedback: r.feedback,
      grade: r.grade,
      updated_at: r.updated_at,
      time_spent: r.time_spent || 0,
    })),
  });
});

route('GET', '/api/assignments/:id', 'any', async c => {
  const aid = int(c.params.id);
  const assignment = await loadAssignment(c.env, aid);
  if (c.session.role === 'teacher') return json({ viewer: 'teacher', assignment, mix: null });
  await assertStudentAssignment(c, aid);
  const mix = mixOut(await first(c.env, 'SELECT * FROM mixes WHERE student_id = ? AND assignment_id = ?', c.student.id, aid));
  if (!assignment.show_feedback) {
    assignment.checks = [];
    if (mix) mix.results = [];
  }
  return json({ viewer: 'student', student: { name: c.student.name, className: c.student.class_name }, assignment, mix });
});

// ---------- mix opslaan ----------
async function saveMix(c) {
  const aid = int(c.params.id);
  await assertStudentAssignment(c, aid);
  const b = await c.body();
  const stateStr = JSON.stringify(b.state || null);
  const metricsStr = JSON.stringify(b.metrics || null);
  if (stateStr.length > MAX_STATE_BYTES || metricsStr.length > MAX_STATE_BYTES) throw new HttpError(413, 'Mix is te groot');
  const existing = await first(c.env, 'SELECT status FROM mixes WHERE student_id = ? AND assignment_id = ?', c.student.id, aid);
  if (existing?.status === 'ingeleverd') throw new HttpError(409, 'Je hebt deze opdracht al ingeleverd');
  const a = await first(c.env, 'SELECT checks, show_feedback FROM assignments WHERE id = ?', aid);
  const { results, score, max } = evaluateChecks(parse(a.checks, []), b.state, b.metrics);
  const active = Math.max(0, Math.min(600, parseInt(b.active) || 0));
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO mixes (student_id, assignment_id, state, metrics, results, score, max_score, time_spent, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT (student_id, assignment_id) DO UPDATE SET
         state = excluded.state, metrics = excluded.metrics, results = excluded.results,
         score = excluded.score, max_score = excluded.max_score,
         time_spent = mixes.time_spent + excluded.time_spent, updated_at = excluded.updated_at`
    ).bind(c.student.id, aid, stateStr, metricsStr, JSON.stringify(results), score, max, active),
    c.env.DB.prepare("UPDATE students SET last_seen = datetime('now') WHERE id = ?").bind(c.student.id),
  ]);
  return json(a.show_feedback ? { ok: true, score, max, results } : { ok: true });
}
route('PUT', '/api/mixes/:id', 'student', saveMix);
route('POST', '/api/mixes/:id', 'student', saveMix);

route('POST', '/api/mixes/:id/submit', 'student', async c => {
  const aid = int(c.params.id);
  await assertStudentAssignment(c, aid);
  const res = await run(c.env,
    "UPDATE mixes SET status = 'ingeleverd', submitted_at = datetime('now') WHERE student_id = ? AND assignment_id = ?",
    c.student.id, aid);
  if (!res.meta.changes) throw new HttpError(400, 'Er is nog geen mix opgeslagen om in te leveren');
  return json({ ok: true });
});

// ---------- audio ----------
route('GET', '/api/stems/:id', 'any', async c => {
  const stem = await first(c.env, 'SELECT * FROM stems WHERE id = ?', int(c.params.id));
  if (!stem) throw new HttpError(404, 'Spoor niet gevonden');
  const obj = await c.env.STEMS.get(stem.r2_key);
  if (!obj) throw new HttpError(404, 'Audiobestand ontbreekt');
  return new Response(obj.body, {
    headers: {
      'content-type': stem.content_type || 'application/octet-stream',
      'content-length': String(obj.size),
      'cache-control': 'private, max-age=31536000, immutable',
      etag: obj.httpEtag,
    },
  });
});

// ================= DOCENT =================

// ---------- klassen ----------
route('GET', '/api/admin/classes', 'teacher', async c => {
  const classes = await all(c.env,
    `SELECT c.*, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count
       FROM classes c ORDER BY c.name`);
  const links = await all(c.env, 'SELECT class_id, assignment_id FROM class_assignments');
  for (const cl of classes) cl.assignment_ids = links.filter(l => l.class_id === cl.id).map(l => l.assignment_id);
  return json({ classes });
});

async function uniqueCode(env) {
  for (let i = 0; i < 20; i++) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const code = [...bytes].map(b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
    if (!(await first(env, 'SELECT 1 FROM classes WHERE code = ?', code))) return code;
  }
  throw new HttpError(500, 'Kon geen unieke klascode maken');
}

route('POST', '/api/admin/classes', 'teacher', async c => {
  const { name } = await c.body();
  if (!name || !String(name).trim()) throw new HttpError(400, 'Geef de klas een naam');
  const code = await uniqueCode(c.env);
  const res = await run(c.env, 'INSERT INTO classes (name, code) VALUES (?, ?)', String(name).trim().slice(0, 60), code);
  return json({ id: res.meta.last_row_id, code });
});

route('PATCH', '/api/admin/classes/:id', 'teacher', async c => {
  const id = int(c.params.id);
  const b = await c.body();
  if (b.name != null) await run(c.env, 'UPDATE classes SET name = ? WHERE id = ?', String(b.name).trim().slice(0, 60), id);
  if (b.active != null) await run(c.env, 'UPDATE classes SET active = ? WHERE id = ?', b.active ? 1 : 0, id);
  if (b.newCode) await run(c.env, 'UPDATE classes SET code = ? WHERE id = ?', await uniqueCode(c.env), id);
  return json({ ok: true });
});

route('DELETE', '/api/admin/classes/:id', 'teacher', async c => {
  await run(c.env, 'DELETE FROM classes WHERE id = ?', int(c.params.id));
  return json({ ok: true });
});

route('PUT', '/api/admin/classes/:id/assignments', 'teacher', async c => {
  const id = int(c.params.id);
  const { assignmentIds = [] } = await c.body();
  const stmts = [c.env.DB.prepare('DELETE FROM class_assignments WHERE class_id = ?').bind(id)];
  for (const aid of assignmentIds) stmts.push(c.env.DB.prepare('INSERT OR IGNORE INTO class_assignments (class_id, assignment_id) VALUES (?, ?)').bind(id, int(aid)));
  await c.env.DB.batch(stmts);
  return json({ ok: true });
});

route('GET', '/api/admin/classes/:id/students', 'teacher', async c => {
  const students = await all(c.env,
    'SELECT id, name, created_at, last_seen, pin_hash IS NOT NULL AS has_pin FROM students WHERE class_id = ? ORDER BY name_key', int(c.params.id));
  return json({ students });
});

route('POST', '/api/admin/students/:id/reset-pin', 'teacher', async c => {
  await run(c.env, 'UPDATE students SET pin_hash = NULL WHERE id = ?', int(c.params.id));
  return json({ ok: true });
});

route('DELETE', '/api/admin/students/:id', 'teacher', async c => {
  await run(c.env, 'DELETE FROM students WHERE id = ?', int(c.params.id));
  return json({ ok: true });
});

// ---------- multitracks ----------
route('GET', '/api/admin/multitracks', 'teacher', async c => {
  const multitracks = await all(c.env,
    `SELECT m.*, (SELECT COUNT(*) FROM stems s WHERE s.multitrack_id = m.id) AS stem_count,
            (SELECT COALESCE(SUM(size), 0) FROM stems s WHERE s.multitrack_id = m.id) AS total_size
       FROM multitracks m ORDER BY m.name`);
  return json({ multitracks });
});

route('POST', '/api/admin/multitracks', 'teacher', async c => {
  const b = await c.body();
  if (!b.name || !String(b.name).trim()) throw new HttpError(400, 'Geef de multitrack een naam');
  const res = await run(c.env, 'INSERT INTO multitracks (name, artist, notes) VALUES (?, ?, ?)',
    String(b.name).trim().slice(0, 100), String(b.artist || '').slice(0, 100), String(b.notes || '').slice(0, 2000));
  return json({ id: res.meta.last_row_id });
});

route('GET', '/api/admin/multitracks/:id', 'teacher', async c => {
  const id = int(c.params.id);
  const mt = await first(c.env, 'SELECT * FROM multitracks WHERE id = ?', id);
  if (!mt) throw new HttpError(404, 'Multitrack niet gevonden');
  mt.stems = await all(c.env, 'SELECT id, channel, name, size, content_type FROM stems WHERE multitrack_id = ? ORDER BY channel', id);
  return json({ multitrack: mt });
});

route('PATCH', '/api/admin/multitracks/:id', 'teacher', async c => {
  const id = int(c.params.id);
  const b = await c.body();
  await run(c.env, 'UPDATE multitracks SET name = COALESCE(?, name), artist = COALESCE(?, artist), notes = COALESCE(?, notes) WHERE id = ?',
    b.name ?? null, b.artist ?? null, b.notes ?? null, id);
  return json({ ok: true });
});

route('DELETE', '/api/admin/multitracks/:id', 'teacher', async c => {
  const id = int(c.params.id);
  const used = await all(c.env, 'SELECT title FROM assignments WHERE multitrack_id = ?', id);
  if (used.length) throw new HttpError(409, `Deze multitrack wordt nog gebruikt in: ${used.map(u => u.title).join(', ')}`);
  const stems = await all(c.env, 'SELECT r2_key FROM stems WHERE multitrack_id = ?', id);
  if (stems.length) await c.env.STEMS.delete(stems.map(s => s.r2_key));
  await run(c.env, 'DELETE FROM multitracks WHERE id = ?', id);
  return json({ ok: true });
});

route('PUT', '/api/admin/multitracks/:id/stems/:ch', 'teacher', async c => {
  const id = int(c.params.id);
  const ch = int(c.params.ch);
  if (ch < 1 || ch > 32) throw new HttpError(400, 'Kanaal moet tussen 1 en 32 liggen');
  if (!(await first(c.env, 'SELECT 1 FROM multitracks WHERE id = ?', id))) throw new HttpError(404, 'Multitrack niet gevonden');
  const len = parseInt(c.req.headers.get('content-length') || '0');
  if (!len) throw new HttpError(411, 'Bestandsgrootte onbekend');
  if (len > MAX_STEM_BYTES) throw new HttpError(413, 'Bestand is te groot (max. 95 MB). Gebruik mp3/ogg of een kortere versie.');
  const name = decodeURIComponent(c.req.headers.get('x-stem-name') || `Kanaal ${ch}`).slice(0, 40);
  const contentType = c.req.headers.get('content-type') || 'application/octet-stream';
  const key = `mt/${id}/${ch}-${crypto.randomUUID()}`;
  await c.env.STEMS.put(key, c.req.body, { httpMetadata: { contentType } });
  const old = await first(c.env, 'SELECT r2_key FROM stems WHERE multitrack_id = ? AND channel = ?', id, ch);
  if (old) await c.env.STEMS.delete(old.r2_key);
  await run(c.env,
    `INSERT INTO stems (multitrack_id, channel, name, r2_key, size, content_type) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (multitrack_id, channel) DO UPDATE SET name = excluded.name, r2_key = excluded.r2_key,
       size = excluded.size, content_type = excluded.content_type, created_at = datetime('now')`,
    id, ch, name, key, len, contentType);
  return json({ ok: true });
});

route('PATCH', '/api/admin/multitracks/:id/stems/:ch', 'teacher', async c => {
  const { name } = await c.body();
  await run(c.env, 'UPDATE stems SET name = ? WHERE multitrack_id = ? AND channel = ?', String(name || '').slice(0, 40), int(c.params.id), int(c.params.ch));
  return json({ ok: true });
});

route('DELETE', '/api/admin/multitracks/:id/stems/:ch', 'teacher', async c => {
  const id = int(c.params.id), ch = int(c.params.ch);
  const old = await first(c.env, 'SELECT r2_key FROM stems WHERE multitrack_id = ? AND channel = ?', id, ch);
  if (old) {
    await c.env.STEMS.delete(old.r2_key);
    await run(c.env, 'DELETE FROM stems WHERE multitrack_id = ? AND channel = ?', id, ch);
  }
  return json({ ok: true });
});

// ---------- opdrachten ----------
route('GET', '/api/admin/assignments', 'teacher', async c => {
  const rows = await all(c.env,
    `SELECT a.*, m.name AS multitrack_name FROM assignments a LEFT JOIN multitracks m ON m.id = a.multitrack_id
      LEFT JOIN lessons l ON l.id = a.lesson_id
      ORDER BY l.id IS NULL, l.position, l.id, a.position, a.id`);
  return json({
    assignments: rows.map(a => ({
      id: a.id, title: a.title, description: a.description, multitrack_id: a.multitrack_id,
      multitrack_name: a.multitrack_id ? a.multitrack_name : songName(a.demo_song),
      demo_song: a.demo_song, lesson_id: a.lesson_id, position: a.position,
      checks: parse(a.checks, []), show_feedback: !!a.show_feedback, start_fader: a.start_fader,
      has_start_state: !!a.start_state,
    })),
  });
});

function assignmentFields(b) {
  if (!b.title || !String(b.title).trim()) throw new HttpError(400, 'Geef de opdracht een titel');
  const checks = (Array.isArray(b.checks) ? b.checks : []).slice(0, 100).map(sanitizeCheck).filter(Boolean);
  return [
    String(b.title).trim().slice(0, 120),
    String(b.description || '').slice(0, 5000),
    b.multitrack_id ? int(b.multitrack_id) : null,
    JSON.stringify(checks),
    b.show_feedback === false ? 0 : 1,
    Number.isFinite(Number(b.start_fader)) ? Number(b.start_fader) : 0,
    SONGS[b.demo_song] ? b.demo_song : DEFAULT_SONG,
    b.lesson_id ? int(b.lesson_id) : null,
    Number.isFinite(Number(b.position)) ? Math.round(Number(b.position)) : 0,
  ];
}

route('POST', '/api/admin/assignments', 'teacher', async c => {
  const res = await run(c.env,
    'INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, demo_song, lesson_id, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ...assignmentFields(await c.body()));
  return json({ id: res.meta.last_row_id });
});

route('PUT', '/api/admin/assignments/:id', 'teacher', async c => {
  await run(c.env,
    'UPDATE assignments SET title = ?, description = ?, multitrack_id = ?, checks = ?, show_feedback = ?, start_fader = ?, demo_song = ?, lesson_id = ?, position = ? WHERE id = ?',
    ...assignmentFields(await c.body()), int(c.params.id));
  return json({ ok: true });
});

route('PUT', '/api/admin/assignments/:id/start-state', 'teacher', async c => {
  const { state } = await c.body();
  const str = state ? JSON.stringify(state) : null;
  if (str && str.length > MAX_STATE_BYTES) throw new HttpError(413, 'Startmix is te groot');
  await run(c.env, 'UPDATE assignments SET start_state = ? WHERE id = ?', str, int(c.params.id));
  return json({ ok: true });
});

route('DELETE', '/api/admin/assignments/:id', 'teacher', async c => {
  await run(c.env, 'DELETE FROM assignments WHERE id = ?', int(c.params.id));
  return json({ ok: true });
});

// ---------- lessen ----------
route('GET', '/api/admin/lessons', 'teacher', async c => {
  const lessons = await all(c.env, 'SELECT * FROM lessons ORDER BY position, id');
  return json({ lessons });
});

function lessonFields(b) {
  if (!b.title || !String(b.title).trim()) throw new HttpError(400, 'Geef de les een titel');
  return [String(b.title).trim().slice(0, 120), String(b.description || '').slice(0, 3000), Math.round(Number(b.position) || 0)];
}

route('POST', '/api/admin/lessons', 'teacher', async c => {
  const res = await run(c.env, 'INSERT INTO lessons (title, description, position) VALUES (?, ?, ?)', ...lessonFields(await c.body()));
  return json({ id: res.meta.last_row_id });
});

route('PUT', '/api/admin/lessons/:id', 'teacher', async c => {
  await run(c.env, 'UPDATE lessons SET title = ?, description = ?, position = ? WHERE id = ?', ...lessonFields(await c.body()), int(c.params.id));
  return json({ ok: true });
});

route('DELETE', '/api/admin/lessons/:id', 'teacher', async c => {
  const id = int(c.params.id);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE assignments SET lesson_id = NULL WHERE lesson_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM lessons WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
});

// Volgorde van opdrachten binnen een les (en verplaatsen naar een les)
route('PUT', '/api/admin/lessons/:id/order', 'teacher', async c => {
  const id = int(c.params.id);
  const { assignmentIds = [] } = await c.body();
  await c.env.DB.batch(assignmentIds.map((aid, k) =>
    c.env.DB.prepare('UPDATE assignments SET lesson_id = ?, position = ? WHERE id = ?').bind(id, k, int(aid))));
  return json({ ok: true });
});

// ---------- voortgang ----------
async function progressData(env, classId) {
  const cls = await first(env, 'SELECT * FROM classes WHERE id = ?', classId);
  if (!cls) throw new HttpError(404, 'Klas niet gevonden');
  const students = await all(env, 'SELECT id, name, last_seen FROM students WHERE class_id = ? ORDER BY name_key', classId);
  const assignments = (await all(env,
    `SELECT a.id, a.title, a.checks, l.title AS lesson_title FROM class_assignments ca
       JOIN assignments a ON a.id = ca.assignment_id LEFT JOIN lessons l ON l.id = a.lesson_id
      WHERE ca.class_id = ? ORDER BY l.id IS NULL, l.position, l.id, a.position, a.id`, classId))
    .map(a => ({ id: a.id, title: a.title, lesson_title: a.lesson_title, max_score: parse(a.checks, []).length }));
  const mixes = await all(env,
    `SELECT m.id, m.student_id, m.assignment_id, m.score, m.max_score, m.status, m.time_spent, m.updated_at,
            m.submitted_at, m.grade, m.feedback IS NOT NULL AND m.feedback != '' AS has_feedback
       FROM mixes m JOIN students s ON s.id = m.student_id WHERE s.class_id = ?`, classId);
  return { class: cls, students, assignments, mixes };
}

route('GET', '/api/admin/progress/:classId', 'teacher', async c => json(await progressData(c.env, int(c.params.classId))));

route('GET', '/api/admin/export/:classId', 'teacher', async c => {
  const d = await progressData(c.env, int(c.params.classId));
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Leerling'];
  for (const a of d.assignments) header.push(`${a.title} - score`, `${a.title} - status`, `${a.title} - minuten`, `${a.title} - cijfer`);
  const lines = [header.map(q).join(';')];
  for (const s of d.students) {
    const row = [s.name];
    for (const a of d.assignments) {
      const m = d.mixes.find(x => x.student_id === s.id && x.assignment_id === a.id);
      row.push(m ? `${m.score}/${a.max_score}` : '', m ? m.status : 'niet gestart', m ? Math.round(m.time_spent / 60) : '', m?.grade || '');
    }
    lines.push(row.map(q).join(';'));
  }
  const filename = `voortgang-${d.class.name.replace(/[^\w-]+/g, '_')}.csv`;
  return new Response('﻿' + lines.join('\r\n'), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${filename}"` },
  });
});

route('GET', '/api/admin/mixes/:id', 'teacher', async c => {
  const m = await first(c.env,
    `SELECT m.*, s.name AS student_name, c.name AS class_name FROM mixes m
       JOIN students s ON s.id = m.student_id JOIN classes c ON c.id = s.class_id WHERE m.id = ?`, int(c.params.id));
  if (!m) throw new HttpError(404, 'Mix niet gevonden');
  const assignment = await loadAssignment(c.env, m.assignment_id);
  return json({ viewer: 'teacher', student: { name: m.student_name, className: m.class_name }, assignment, mix: mixOut(m) });
});

route('PATCH', '/api/admin/mixes/:id', 'teacher', async c => {
  const id = int(c.params.id);
  const b = await c.body();
  if (b.feedback !== undefined) await run(c.env, 'UPDATE mixes SET feedback = ? WHERE id = ?', String(b.feedback || '').slice(0, 5000), id);
  if (b.grade !== undefined) await run(c.env, 'UPDATE mixes SET grade = ? WHERE id = ?', String(b.grade || '').slice(0, 20), id);
  if (b.status === 'bezig') await run(c.env, "UPDATE mixes SET status = 'bezig', submitted_at = NULL WHERE id = ?", id);
  return json({ ok: true });
});
