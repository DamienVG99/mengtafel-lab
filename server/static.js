// Serveert de map public/, zoals Cloudflare Workers Assets dat doet (incl. /pagina → /pagina.html).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

async function findFile(root, pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { return null; }
  const candidates = p.endsWith('/') ? [p + 'index.html'] : [p, p + '.html', p + '/index.html'];
  for (const c of candidates) {
    const file = path.resolve(root, '.' + c);
    if (file !== root && !file.startsWith(root + path.sep)) return null;
    try {
      const st = await fsp.stat(file);
      if (st.isFile()) return { file, st };
    } catch {}
  }
  return null;
}

export async function serveStatic(req, root) {
  if (!['GET', 'HEAD'].includes(req.method)) return new Response('Method Not Allowed', { status: 405 });
  const url = new URL(req.url);
  // /index.html → / en /docent.html → /docent, net als bij Cloudflare
  if (url.pathname.endsWith('.html')) {
    const clean = url.pathname.replace(/(index)?\.html$/, '');
    if (await findFile(root, url.pathname)) return Response.redirect(new URL(clean + url.search, url), 307);
  }
  const found = await findFile(root, url.pathname);
  if (!found) return new Response('Niet gevonden', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const { file, st } = found;
  const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const headers = {
    'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
    'cache-control': 'public, max-age=0, must-revalidate',
    etag,
  };
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  headers['content-length'] = String(st.size);
  return new Response(req.method === 'HEAD' ? null : Readable.toWeb(fs.createReadStream(file)), { headers });
}
