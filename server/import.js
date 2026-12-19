// Importeert multitracks uit een map bij het opstarten.
//
// Structuur:  <IMPORT_DIR>/<naam van de multitrack>/01 Kick.wav, 02 Snare.wav, …
// Optioneel:  <IMPORT_DIR>/<naam>/multitrack.json
//   { "name": "Mijn nummer", "artist": "Band", "notes": "…",
//     "channels": { "01 Kick.wav": "Kick in", … }   // eigen kanaalnamen per bestand
//     "assignment": true }                          // maak er meteen een vrije mix-opdracht van (standaard aan)
//
// Een multitrack wordt maar één keer geïmporteerd (herkend aan de naam).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const AUDIO = {
  '.wav': 'audio/wav',
  '.wave': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.aif': 'audio/aiff',
  '.aiff': 'audio/aiff',
  '.webm': 'audio/webm',
};

export const stemName = file =>
  file.replace(/\.[^.]+$/, '').replace(/^[\d\s._-]+/, '').replace(/[_]+/g, ' ').trim().slice(0, 20) || file.slice(0, 20);

const natural = new Intl.Collator('nl', { numeric: true, sensitivity: 'base' });

export async function importMultitracks(env, dir) {
  if (!fs.existsSync(dir)) return;
  const folders = (await fsp.readdir(dir, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('.'));
  for (const folder of folders.sort((a, b) => natural.compare(a.name, b.name))) {
    try {
      await importOne(env, path.join(dir, folder.name), folder.name);
    } catch (e) {
      console.error(`Import van "${folder.name}" mislukt: ${e.message}`);
    }
  }
}

async function importOne(env, folder, folderName) {
  let meta = {};
  const metaFile = path.join(folder, 'multitrack.json');
  if (fs.existsSync(metaFile)) meta = JSON.parse(await fsp.readFile(metaFile, 'utf8'));
  const name = String(meta.name || folderName).trim().slice(0, 100);

  const exists = await env.DB.prepare('SELECT id FROM multitracks WHERE name = ?').bind(name).first();
  if (exists) return;

  const files = (await fsp.readdir(folder))
    .filter(f => !f.startsWith('.') && AUDIO[path.extname(f).toLowerCase()])
    .sort(natural.compare);
  if (!files.length) return;
  if (files.length > 32) console.warn(`"${name}" heeft ${files.length} sporen; alleen de eerste 32 worden geïmporteerd.`);

  const { meta: m } = await env.DB.prepare('INSERT INTO multitracks (name, artist, notes) VALUES (?, ?, ?)')
    .bind(name, String(meta.artist || '').slice(0, 100), String(meta.notes || '').slice(0, 2000)).run();
  const id = m.last_row_id;

  const channelNames = meta.channels || {};
  let ch = 0;
  for (const f of files.slice(0, 32)) {
    ch++;
    const file = path.join(folder, f);
    const size = (await fsp.stat(file)).size;
    const key = `mt/${id}/${ch}-${crypto.randomUUID()}`;
    await env.STEMS.put(key, fs.createReadStream(file));
    await env.DB.prepare('INSERT INTO stems (multitrack_id, channel, name, r2_key, size, content_type) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, ch, String(channelNames[f] || stemName(f)).slice(0, 40), key, size, AUDIO[path.extname(f).toLowerCase()]).run();
  }

  if (meta.assignment !== false) {
    await env.DB.prepare(
      'INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(`Vrije mix: ${name}`.slice(0, 120),
        meta.description || `Maak een complete mix van "${name}"${meta.artist ? ` van ${meta.artist}` : ''}. Zorg dat alle instrumenten goed te horen zijn en dat de master niet clipt.`,
        id, JSON.stringify(meta.checks || [
          { id: 'c1', type: 'master_peak', min: -12, max: -1 },
          { id: 'c2', type: 'no_clip' },
        ]), 1, -10).run();
  }
  console.log(`Multitrack geïmporteerd: "${name}" (${ch} sporen)`);
}
