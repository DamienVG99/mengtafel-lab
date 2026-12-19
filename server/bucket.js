// R2-compatibele opslag op schijf (alleen wat src/worker.js gebruikt: get, put, delete).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export class DiskBucket {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
  }

  _file(key) {
    const file = path.resolve(this.dir, key);
    if (!file.startsWith(this.dir + path.sep)) throw new Error('Ongeldige sleutel');
    return file;
  }

  async get(key) {
    const file = this._file(key);
    let st;
    try { st = await fsp.stat(file); } catch { return null; }
    return {
      size: st.size,
      httpEtag: `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`,
      body: Readable.toWeb(fs.createReadStream(file)),
    };
  }

  async put(key, body) {
    const file = this._file(key);
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.part`;
    let src;
    if (body instanceof ReadableStream) src = Readable.fromWeb(body);
    else if (body instanceof ArrayBuffer || ArrayBuffer.isView(body) || typeof body === 'string') src = Readable.from([Buffer.from(body)]);
    else src = body;
    await pipeline(src, fs.createWriteStream(tmp));
    await fsp.rename(tmp, file);
    return { key };
  }

  async delete(keys) {
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      await fsp.rm(this._file(key), { force: true });
    }
  }
}
