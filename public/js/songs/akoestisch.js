// Demo-song 4: akoestisch / singer-songwriter (G majeur, 76 bpm).
// Bewuste problemen:
//  - Akoestische gitaar: dreunt (microfoon te dicht bij het klankgat → veel 100-200 Hz)
//  - Zang: plofklanken (p/b) en heel veel verschil tussen zacht en hard
//  - Cajon veel te zacht opgenomen, shaker veel te hard
//  - Ruimtemicrofoon: staat in omgekeerde fase t.o.v. de gitaar → samen klinkt het dun (Ø FASE-knop)
import { SONGS } from './index.js';
import { timeline, mtof, rng, noiseBuffer, env, filter, noiseHit, voiceNote, syllable, ksPluck, playSamples, pianoNote, diatonic, renderSong } from './synth.js';

const S = timeline(76, 12, 2.5);
const { BEAT, BAR, beats } = S;
const SCALE = [7, 9, 11, 0, 2, 4, 6]; // G majeur

// G – D – Em – C (open akkoorden, 6 snaren waar het kan)
const GUITAR = [
  [43, 47, 50, 55, 59, 67],
  [50, 57, 62, 66],
  [40, 47, 52, 55, 59, 64],
  [48, 52, 55, 60, 64],
];
const MELODY = [
  [[0, 1, 71], [1, 1, 74], [2, 2, 74]],
  [[0, 1, 72], [1, 1, 71], [2, 2, 69]],
  [[0, 1.5, 67], [1.5, 0.5, 69], [2, 2, 71]],
  [[0, 1, 72], [1, 1, 71], [2, 1.5, 67]],
];
const chorus = bar => bar >= 8;

const pluckCache = new Map();
function pluck(midi, seconds, bright, seed) {
  const key = `${midi}|${seconds}|${bright}|${seed}`;
  if (!pluckCache.has(key)) pluckCache.set(key, ksPluck(mtof(midi), seconds, { bright, seed, damp: 0.997 }));
  return pluckCache.get(key);
}

function strum(ctx, out) {
  const r = rng(3);
  beats((bar, t0) => {
    const chord = GUITAR[bar % 4];
    // D  D U  U D U
    for (const [b, up, lvl] of [[0, false, 1], [1, false, 0.8], [1.5, true, 0.5], [2.5, true, 0.6], [3, false, 0.8], [3.5, true, 0.5]]) {
      const strings = up ? chord.slice(-4).reverse() : chord;
      strings.forEach((m, k) => {
        const t = t0 + b * BEAT + k * 0.012 + r() * 0.004;
        playSamples(ctx, out, pluck(m, 1.6, up ? 0.7 : 0.55, m), t, lvl * (chorus(bar) ? 0.3 : 0.22));
      });
    }
  });
}

function vocal(ctx, out, { harmony = 0, plosives = false } = {}) {
  const n = noiseBuffer(ctx, 2, 31);
  beats((bar, t0) => {
    if (bar < 2 || (harmony && !chorus(bar))) return;
    const lvl = chorus(bar) ? 1 : bar < 4 ? 0.2 : 0.35; // heel zacht begin, hard refrein
    MELODY[bar % 4].forEach(([b, len, note], k) => {
      const t = t0 + b * BEAT;
      const m = harmony ? diatonic(note, harmony, SCALE) : note;
      if (plosives && k === 0 && bar % 2 === 0) syllable(ctx, out, t - 0.03, { noise: n, cons: 'p', dur: 0.01, level: 1.2, pitch: 80 });
      voiceNote(ctx, out, t, len * BEAT, m, { level: lvl, vowel: (bar + k) % 5, vibrato: 0.015 });
    });
  });
}

const RENDER = {
  'Akoestische gitaar'(ctx, out) {
    // microfoon vlak voor het klankgat: veel te veel laag
    const boom = filter(ctx, 'peaking', 140, 1.1, 10);
    boom.connect(out);
    strum(ctx, boom);
  },
  'Gitaar picking'(ctx, out) {
    beats((bar, t0) => {
      if (bar < 4) return;
      const chord = GUITAR[bar % 4];
      const order = [0, 2, 1, 3, chord.length - 1, 3, 1, 2];
      order.forEach((idx, s) => {
        const m = chord[Math.min(idx, chord.length - 1)] + 12;
        playSamples(ctx, out, pluck(m, 1.4, 0.8, m + 100), t0 + s * BEAT / 2, 0.4);
      });
    });
  },
  Piano(ctx, out) {
    beats((bar, t0) => {
      if (bar < 4) return;
      const chord = GUITAR[bar % 4].slice(-3);
      for (const b of [0, 2]) for (const m of chord) pianoNote(ctx, out, t0 + b * BEAT, m, { dur: 2 * BEAT + 0.8, level: 0.3 });
      pianoNote(ctx, out, t0, GUITAR[bar % 4][0] - 12, { dur: BAR, level: 0.35 });
    });
  },
  Strijkers(ctx, out) {
    const lp = filter(ctx, 'lowpass', 1400);
    lp.connect(out);
    beats((bar, t0) => {
      if (!chorus(bar)) return;
      const m = GUITAR[bar % 4][0];
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(m);
      const vib = ctx.createOscillator();
      vib.frequency.value = 5;
      const va = ctx.createGain();
      va.gain.value = mtof(m) * 0.006;
      vib.connect(va).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.6, t0 + 0.6);
      g.gain.setValueAtTime(0.6, t0 + BAR - 0.3);
      g.gain.linearRampToValueAtTime(0, t0 + BAR + 0.2);
      o.connect(g).connect(lp);
      o.start(t0); vib.start(t0);
      o.stop(t0 + BAR + 0.3); vib.stop(t0 + BAR + 0.3);
    });
  },
  Cajon(ctx, out) {
    const n = noiseBuffer(ctx, 2, 41);
    beats((bar, t0) => {
      if (bar < 4) return;
      for (const [b, slap] of [[0, false], [1, true], [1.75, false], [2.5, false], [3, true]]) {
        const t = t0 + b * BEAT;
        if (slap) {
          noiseHit(ctx, n, t, { type: 'bandpass', freq: 2200, q: 0.9, decay: 0.12, level: 0.8, dest: out });
          const o = ctx.createOscillator();
          o.frequency.value = 260;
          o.connect(env(ctx, t, 0.001, 0.08, 0.5, out));
          o.start(t); o.stop(t + 0.1);
        } else {
          const o = ctx.createOscillator();
          o.frequency.setValueAtTime(110, t);
          o.frequency.exponentialRampToValueAtTime(65, t + 0.08);
          o.connect(env(ctx, t, 0.002, 0.3, 1, out));
          o.start(t); o.stop(t + 0.35);
        }
      }
    });
  },
  Shaker(ctx, out) {
    const n = noiseBuffer(ctx, 2, 42);
    beats((bar, t0) => {
      if (bar < 2) return;
      for (let s = 0; s < 8; s++) {
        noiseHit(ctx, n, t0 + s * BEAT / 2, { type: 'bandpass', freq: 5500, q: 1.2, decay: 0.09, attack: 0.02, level: s % 2 ? 1 : 0.6, dest: out });
      }
    });
  },
  Zang(ctx, out) { vocal(ctx, out, { plosives: true }); },
  'Tweede stem'(ctx, out) { vocal(ctx, out, { harmony: 2 }); },
  Ruimtemicrofoon(ctx, out) {
    // hoort vooral de gitaar (en wat zang) + een kleine ruimte, maar staat in omgekeerde fase
    const flip = ctx.createGain();
    flip.gain.value = -1;
    flip.connect(out);
    const room = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 0.6);
    const ir = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = ir.getChannelData(0);
    const r = rng(55);
    for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.12)) * 0.012;
    d[0] = 1;
    room.buffer = ir;
    room.normalize = false;
    room.connect(flip);
    // dezelfde dreunende gitaar, want de microfoons staan dicht bij elkaar
    const boom = filter(ctx, 'peaking', 140, 1.1, 10);
    boom.connect(room);
    strum(ctx, boom);
    const v = ctx.createGain();
    v.gain.value = 0.25;
    v.connect(room);
    vocal(ctx, v);
  },
};

const TARGET_PEAK = {
  'Akoestische gitaar': -7, 'Gitaar picking': -14, Piano: -13, Strijkers: -16, Cajon: -30,
  Shaker: -4, Zang: -5, 'Tweede stem': -15, Ruimtemicrofoon: -8,
};

export function render(onProgress) {
  return renderSong({
    duration: S.DURATION,
    channels: SONGS.akoestisch.channels.map(name => ({ name, peak: TARGET_PEAK[name], render: (ctx, out) => RENDER[name](ctx, out) })),
  }, onProgress);
}
