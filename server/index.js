// Node-server voor de Docker-versie van Mengtafel Lab.
// Draait dezelfde code als de Cloudflare Worker (src/worker.js), maar met:
//   - SQLite (node:sqlite) in plaats van D1
//   - een map op schijf in plaats van R2 voor de audiosporen
//   - de map public/ als statische bestanden
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { openDatabase, migrate } from './db.js';
import { DiskBucket } from './bucket.js';
import { serveStatic } from './static.js';
import { importMultitracks } from './import.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = parseInt(process.env.PORT || '8080', 10);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const IMPORT_DIR = path.resolve(process.env.IMPORT_DIR || path.join(ROOT, 'multitracks'));

fs.mkdirSync(DATA_DIR, { recursive: true });

// SESSION_SECRET: uit de omgeving, anders één keer genereren en bewaren op het volume
function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(DATA_DIR, 'session-secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}

if (!process.env.TEACHER_PASSWORD) {
  console.warn('Let op: TEACHER_PASSWORD is niet ingesteld. Docenten kunnen pas inloggen als je deze omgevingsvariabele zet.');
}

const db = openDatabase(path.join(DATA_DIR, 'mengtafel.sqlite'));
migrate(db, path.join(ROOT, 'migrations'));

const env = {
  DB: db,
  STEMS: new DiskBucket(path.join(DATA_DIR, 'stems')),
  ASSETS: { fetch: req => serveStatic(req, path.join(ROOT, 'public')) },
  SESSION_SECRET: sessionSecret(),
  TEACHER_PASSWORD: process.env.TEACHER_PASSWORD || '',
};

await importMultitracks(env, IMPORT_DIR);

// Achter een reverse proxy (Traefik, Caddy, nginx …) komt https binnen als X-Forwarded-Proto.
const TRUST_PROXY = process.env.TRUST_PROXY !== 'false';

const server = http.createServer(async (req, res) => {
  try {
    const proto = TRUST_PROXY && req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0].trim() : 'http';
    const host = (TRUST_PROXY && req.headers['x-forwarded-host']) || req.headers.host || 'localhost';
    const url = new URL(req.url, `${proto}://${host}`);

    if (url.pathname === '/healthz') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      return res.end('ok');
    }

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach(x => headers.append(k, x));
      else if (v != null) headers.set(k, v);
    }
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(url, {
      method: req.method,
      headers,
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: hasBody ? 'half' : undefined,
    });

    const response = await worker.fetch(request, env);
    const out = {};
    response.headers.forEach((v, k) => {
      if (k === 'set-cookie') return;
      out[k] = v;
    });
    const cookies = response.headers.getSetCookie?.() || [];
    if (cookies.length) out['set-cookie'] = cookies;
    res.writeHead(response.status, out);
    if (!response.body || req.method === 'HEAD') return res.end();
    Readable.fromWeb(response.body).on('error', () => res.destroy()).pipe(res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Er ging iets mis op de server');
  }
});

server.requestTimeout = 0; // grote uploads mogen lang duren
server.listen(PORT, () => console.log(`Mengtafel Lab draait op http://localhost:${PORT} (data: ${DATA_DIR})`));

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close();
    db.close();
    process.exit(0);
  });
}
