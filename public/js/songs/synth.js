// Gedeelde bouwstenen om demo-songs in de browser te genereren (OfflineAudioContext).
export const SR = 44100;
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tijdlijn van een nummer: tempo, aantal maten en een helper om per maat iets te plannen.
export function timeline(bpm, bars, tail = 1.5) {
  const BEAT = 60 / bpm;
  const BAR = BEAT * 4;
  return {
    bpm, bars, BEAT, BAR,
    DURATION: bars * BAR + tail,
    beats(fn) { for (let bar = 0; bar < bars; bar++) fn(bar, bar * BAR); },
  };
}

export function noiseBuffer(ctx, seconds, seed) {
  const r = rng(seed);
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  return b;
}

export function env(ctx, t, attack, decay, peak = 1, dest) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0005, t + attack + decay);
  if (dest) g.connect(dest);
  return g;
}

export function filter(ctx, type, freq, q = 0.707, gain = 0) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.gain.value = gain;
  return f;
}

export function noiseHit(ctx, noise, t, { type, freq, q = 1, decay, level, dest, attack = 0.001 }) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = filter(ctx, type, freq, q);
  const g = env(ctx, t, attack, decay, level, dest);
  src.connect(f).connect(g);
  src.start(t, (t * 7.3) % Math.max(0.1, noise.duration - decay - 0.1));
  src.stop(t + attack + decay + 0.05);
}

// ---------- drums ----------
export function kick(ctx, out, t, { f0 = 150, f1 = 45, decay = 0.45, level = 1, click = 0.4, noise } = {}) {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + 0.12);
  o.connect(env(ctx, t, 0.002, decay, level, out));
  o.start(t); o.stop(t + decay + 0.05);
  if (noise && click) noiseHit(ctx, noise, t, { type: 'highpass', freq: 3000, decay: 0.012, level: click * level, dest: out });
}

export function snare(ctx, out, t, { noise, tone = 190, decay = 0.2, level = 1, box = 0 } = {}) {
  noiseHit(ctx, noise, t, { type: 'bandpass', freq: 1900, q: 0.7, decay, level, dest: out });
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(tone * 1.1, t);
  o.frequency.exponentialRampToValueAtTime(tone * 0.9, t + 0.08);
  o.connect(env(ctx, t, 0.001, 0.12, 0.6 * level, out));
  o.start(t); o.stop(t + 0.2);
  if (box) {
    // "doosklank": een resonantie rond 500 Hz
    const b = ctx.createOscillator();
    b.frequency.value = 480;
    b.connect(env(ctx, t, 0.001, 0.16, box * level, out));
    b.start(t); b.stop(t + 0.2);
  }
}

export function tom(ctx, out, t, f, { noise, decay = 0.55, level = 1 } = {}) {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(f * 1.5, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
  o.connect(env(ctx, t, 0.002, decay, level, out));
  o.start(t); o.stop(t + decay + 0.05);
  if (noise) noiseHit(ctx, noise, t, { type: 'bandpass', freq: 900, q: 0.8, decay: 0.06, level: 0.35 * level, dest: out });
}

export function hat(ctx, out, t, { noise, open = false, level = 1, freq = 7500 } = {}) {
  noiseHit(ctx, noise, t, { type: 'highpass', freq, decay: open ? 0.3 : 0.05, level, dest: out });
}

export function crash(ctx, out, t, { noise, level = 1, decay = 1.6 } = {}) {
  noiseHit(ctx, noise, t, { type: 'highpass', freq: 4500, decay, level, dest: out });
  noiseHit(ctx, noise, t, { type: 'bandpass', freq: 3200, q: 2, decay: decay * 0.6, level: level * 0.5, dest: out });
}

export function clap(ctx, out, t, { noise, level = 1 } = {}) {
  for (const [dt, l] of [[0, 0.8], [0.011, 0.7], [0.022, 0.9]]) {
    noiseHit(ctx, noise, t + dt, { type: 'bandpass', freq: 1300, q: 1.2, decay: 0.012, level: l * level, dest: out });
  }
  noiseHit(ctx, noise, t + 0.03, { type: 'bandpass', freq: 1100, q: 0.9, decay: 0.18, level: 0.6 * level, dest: out });
}

// ---------- stemmen ----------
// Formanten van klinkers: a, o, e, oe, i
export const VOWELS = [[800, 1150, 2900], [450, 800, 2830], [400, 2000, 2550], [350, 600, 2700], [300, 2300, 3000]];

export function voiceNote(ctx, out, t, dur, midi, { level = 1, vowel = 0, vibrato = 0.012, glide = 0, bright = 1 } = {}) {
  const f = mtof(midi);
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f * Math.pow(2, glide / 12), t);
  if (glide) o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.12, dur / 2));
  const vib = ctx.createOscillator();
  vib.frequency.value = 5.5;
  const vibAmt = ctx.createGain();
  vibAmt.gain.setValueAtTime(0, t);
  vibAmt.gain.linearRampToValueAtTime(f * vibrato, t + dur);
  vib.connect(vibAmt).connect(o.frequency);
  const g = ctx.createGain();
  const a = Math.min(0.06, dur / 3);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + a);
  g.gain.setValueAtTime(level, Math.max(t + a, t + dur - 0.08));
  g.gain.linearRampToValueAtTime(0, t + dur);
  const [f1, f2, f3] = VOWELS[vowel % VOWELS.length];
  for (const [ff, q, amp] of [[f1, 8, 1], [f2, 10, 0.5], [f3, 12, 0.25 * bright]]) {
    const bp = filter(ctx, 'bandpass', ff, q);
    const ga = ctx.createGain();
    ga.gain.value = amp * 3;
    o.connect(bp).connect(ga).connect(g);
  }
  g.connect(out);
  o.start(t); vib.start(t);
  o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
}

// Een "gesproken" lettergreep: medeklinker (ruis) + korte klinker met dalende toon.
export function syllable(ctx, out, t, { noise, pitch = 130, dur = 0.14, vowel = 0, cons = null, level = 1, sibilance = 1 }) {
  let tv = t;
  if (cons === 's' || cons === 'z') {
    noiseHit(ctx, noise, t, { type: 'bandpass', freq: 6800, q: 1.4, decay: 0.07, attack: 0.02, level: 0.9 * sibilance * level, dest: out });
    tv = t + 0.06;
  } else if (cons === 't' || cons === 'k') {
    noiseHit(ctx, noise, t, { type: 'highpass', freq: cons === 't' ? 3500 : 1800, decay: 0.015, level: 0.6 * level, dest: out });
    tv = t + 0.02;
  } else if (cons === 'p' || cons === 'b') {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(35, t + 0.08);
    o.connect(env(ctx, t, 0.003, 0.1, 0.7 * level, out));
    o.start(t); o.stop(t + 0.14);
    tv = t + 0.02;
  }
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(pitch * 1.15, tv);
  o.frequency.exponentialRampToValueAtTime(pitch * 0.9, tv + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, tv);
  g.gain.linearRampToValueAtTime(level, tv + 0.015);
  g.gain.setValueAtTime(level, tv + dur * 0.6);
  g.gain.linearRampToValueAtTime(0, tv + dur);
  const [f1, f2, f3] = VOWELS[vowel % VOWELS.length];
  for (const [ff, q, amp] of [[f1, 6, 1], [f2, 8, 0.6], [f3, 10, 0.35]]) {
    const bp = filter(ctx, 'bandpass', ff, q);
    const ga = ctx.createGain();
    ga.gain.value = amp * 3;
    o.connect(bp).connect(ga).connect(g);
  }
  g.connect(out);
  o.start(tv); o.stop(tv + dur + 0.02);
}

// ---------- snaren en toetsen ----------
// Karplus-Strong: een getokkelde snaar, berekend als losse samples.
export function ksPluck(freq, seconds, { damp = 0.996, bright = 0.5, seed = 1, sr = SR } = {}) {
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  const N = Math.max(2, Math.round(sr / freq));
  const buf = new Float32Array(N);
  const r = rng(seed);
  let lp = 0;
  for (let i = 0; i < N; i++) { lp += bright * ((r() * 2 - 1) - lp); buf[i] = lp; }
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const cur = buf[idx];
    out[i] = cur;
    const nxt = buf[(idx + 1) % N];
    buf[idx] = damp * 0.5 * (cur + nxt);
    idx = (idx + 1) % N;
  }
  const fade = Math.min(n, 400);
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
  return out;
}

export function playSamples(ctx, out, samples, t, gain = 1) {
  const b = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  b.copyToChannel(samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = b;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(out);
  src.start(t);
}

export function distortion(ctx, amount = 20) {
  const ws = ctx.createWaveShaper();
  const curve = new Float32Array(2048);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(amount * x) / Math.tanh(amount);
  }
  ws.curve = curve;
  ws.oversample = '2x';
  return ws;
}

let pianoWave;
export function pianoNote(ctx, out, t, midi, { dur = 2.5, level = 1 } = {}) {
  if (!pianoWave || pianoWave.ctx !== ctx) {
    const N = 14;
    const real = new Float32Array(N), imag = new Float32Array(N);
    for (let n = 1; n < N; n++) imag[n] = 1 / Math.pow(n, 1.4) * (n % 7 === 0 ? 0.2 : 1);
    pianoWave = { ctx, wave: ctx.createPeriodicWave(real, imag) };
  }
  const f = mtof(midi);
  const o = ctx.createOscillator();
  o.setPeriodicWave(pianoWave.wave);
  o.frequency.value = f;
  const lp = filter(ctx, 'lowpass', 1, 0.5);
  lp.frequency.setValueAtTime(Math.min(12000, f * 14), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 2), t + dur);
  o.connect(lp).connect(env(ctx, t, 0.004, dur, level, out));
  o.start(t); o.stop(t + dur + 0.05);
}

// Elektrische piano (FM): zachte bel-achtige klank.
export function epianoNote(ctx, out, t, midi, { dur = 1.5, level = 1 } = {}) {
  const f = mtof(midi);
  const car = ctx.createOscillator();
  car.frequency.value = f;
  const mod = ctx.createOscillator();
  mod.frequency.value = f;
  const idx = ctx.createGain();
  idx.gain.setValueAtTime(f * 2.2, t);
  idx.gain.exponentialRampToValueAtTime(f * 0.1, t + 0.4);
  mod.connect(idx).connect(car.frequency);
  car.connect(env(ctx, t, 0.003, dur, level, out));
  car.start(t); mod.start(t);
  car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
}

export function diatonic(m, steps, scale) {
  const pc = ((m % 12) + 12) % 12;
  const idx = scale.indexOf(pc);
  if (idx < 0) return m + steps * 2;
  let octave = Math.floor(m / 12);
  let i = idx + steps;
  while (i < 0) { i += 7; octave--; }
  while (i >= 7) { i -= 7; octave++; }
  let note = octave * 12 + scale[i];
  if (note - m > 6) note -= 12;
  if (m - note > 12) note += 12;
  return note;
}

/**
 * Rendert alle kanalen van een song.
 * channels: [{ name, peak (doel-piek in dBFS), render(ctx, out) }]
 */
export async function renderSong({ channels, duration }, onProgress) {
  const buffers = [];
  let done = 0;
  for (const ch of channels) {
    const ctx = new OfflineAudioContext(1, Math.floor(SR * duration), SR);
    const out = ctx.createGain();
    out.connect(ctx.destination);
    await ch.render(ctx, out);
    const buf = await ctx.startRendering();
    const d = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    const k = peak ? Math.pow(10, ch.peak / 20) / peak : 1;
    for (let i = 0; i < d.length; i++) d[i] *= k;
    buffers.push(buf);
    onProgress?.(++done, channels.length);
  }
  return buffers;
}
