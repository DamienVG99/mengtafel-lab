// Rooktest voor de Node/Docker-versie: start de server met een lege database en loopt de belangrijkste routes langs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mengtafel-'));
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
let proc;

// Minimale geldige WAV (mono, 8 kHz, 0,1 s stilte)
function wav() {
  const n = 800, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24); buf.writeUInt32LE(16000, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  return buf;
}

before(async () => {
  const imp = path.join(tmp, 'import', 'Testnummer');
  fs.mkdirSync(imp, { recursive: true });
  fs.writeFileSync(path.join(imp, '01 Kick.wav'), wav());
  fs.writeFileSync(path.join(imp, '02 Zang.wav'), wav());
  proc = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: path.join(tmp, 'data'), IMPORT_DIR: path.join(tmp, 'import'), TEACHER_PASSWORD: 'geheim' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(BASE + '/healthz')).ok) return; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('Server start niet');
});

after(() => {
  proc?.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const jar = {};
async function call(who, method, url, body) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'content-type': 'application/json', cookie: jar[who] || '' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const c = res.headers.get('set-cookie');
  if (c) jar[who] = c.split(';')[0];
  return { status: res.status, data: res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text() };
}

test('statische pagina\'s', async () => {
  assert.equal((await fetch(BASE + '/')).status, 200);
  assert.equal((await fetch(BASE + '/mixer')).status, 200);
  assert.equal((await fetch(BASE + '/js/engine.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await fetch(BASE + '/%2e%2e/package.json')).status, 404);
});

test('docent logt in, ziet de geïmporteerde multitrack en de lessen', async () => {
  assert.equal((await call('t', 'POST', '/api/teacher/login', { password: 'fout' })).status, 401);
  assert.equal((await call('t', 'POST', '/api/teacher/login', { password: 'geheim' })).status, 200);
  const { data } = await call('t', 'GET', '/api/admin/multitracks');
  assert.equal(data.multitracks.length, 1);
  assert.equal(data.multitracks[0].stem_count, 2);
  const mt = (await call('t', 'GET', `/api/admin/multitracks/${data.multitracks[0].id}`)).data.multitrack;
  assert.deepEqual(mt.stems.map(s => s.name), ['Kick', 'Zang']);
  const lessons = (await call('t', 'GET', '/api/admin/lessons')).data.lessons;
  assert.ok(lessons.length >= 6);
});

test('upload, download en verwijderen van een spoor', async () => {
  const id = (await call('t', 'GET', '/api/admin/multitracks')).data.multitracks[0].id;
  const body = wav();
  const up = await fetch(`${BASE}/api/admin/multitracks/${id}/stems/3`, {
    method: 'PUT', body, headers: { cookie: jar.t, 'content-type': 'audio/wav', 'x-stem-name': 'Gitaar' },
  });
  assert.equal(up.status, 200);
  const stem = (await call('t', 'GET', `/api/admin/multitracks/${id}`)).data.multitrack.stems.find(s => s.channel === 3);
  const dl = await fetch(`${BASE}/api/stems/${stem.id}`, { headers: { cookie: jar.t } });
  assert.equal(dl.status, 200);
  assert.deepEqual(Buffer.from(await dl.arrayBuffer()), body);
  assert.equal((await call('t', 'DELETE', `/api/admin/multitracks/${id}/stems/3`)).status, 200);
});

test('leerling logt in, slaat een mix op en levert in', async () => {
  const cls = (await call('t', 'POST', '/api/admin/classes', { name: '3B' })).data;
  const assignments = (await call('t', 'GET', '/api/admin/assignments')).data.assignments;
  const free = assignments.find(a => a.title === 'Vrije mix: Testnummer');
  assert.ok(free, 'vrije mix-opdracht is aangemaakt');
  await call('t', 'PUT', `/api/admin/classes/${cls.id}/assignments`, { assignmentIds: [free.id] });

  assert.equal((await call('s', 'POST', '/api/student/login', { code: cls.code, name: 'Sam', pin: '1234' })).status, 200);
  const list = (await call('s', 'GET', '/api/student/assignments')).data.assignments;
  assert.equal(list.length, 1);
  const save = await call('s', 'PUT', `/api/mixes/${free.id}`, { state: { channels: [] }, metrics: { masterPeak: -6, masterClips: 0, recentPlay: 30 }, active: 30 });
  assert.equal(save.status, 200);
  assert.equal(save.data.score, 2);
  assert.equal((await call('s', 'POST', `/api/mixes/${free.id}/submit`)).status, 200);
  assert.equal((await call('s', 'PUT', `/api/mixes/${free.id}`, { state: {} })).status, 409);

  const progress = (await call('t', 'GET', `/api/admin/progress/${cls.id}`)).data;
  assert.equal(progress.mixes[0].status, 'ingeleverd');
});
