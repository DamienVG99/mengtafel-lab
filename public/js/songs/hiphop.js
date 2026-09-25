// Demo-song 3: hiphop beat (F mineur, 88 bpm).
// Bewuste problemen:
//  - 808: veel te heet opgenomen (bijna 0 dBFS) en botst met de kick
//  - Rap: scherpe sisklanken (s/z) rond 7 kHz en wisselend volume
//  - Hi-hats: veel te hard en fel
//  - Strings: sample met vinylgekraak en laag gebrom
import { SONGS } from './index.js';
import { timeline, mtof, rng, noiseBuffer, env, filter, noiseHit, kick, clap, hat, voiceNote, syllable, epianoNote, distortion, renderSong } from './synth.js';

const S = timeline(88, 12, 2);
const { BEAT, BAR, beats } = S;

// Fm – Db – Eb – Cm
const CHORDS = [[53, 56, 60], [49, 53, 56], [51, 55, 58], [48, 51, 55]];
const ROOTS = [29, 25, 27, 24 + 12];
const HITS = [0, 1.75, 2.5];
const rapBar = bar => bar >= 1 && bar < 8;
const hookBar = bar => bar >= 8;

const HOOK = [
  [[0, 1.5, 68], [1.5, 0.5, 67], [2, 2, 65]],
  [[0, 1, 65], [1, 1, 68], [2, 2, 68]],
  [[0, 1.5, 70], [1.5, 0.5, 68], [2, 2, 67]],
  [[0, 1, 67], [1, 1, 65], [2, 2, 63]],
];

const RENDER = {
  '808'(ctx, out) {
    const sat = distortion(ctx, 2.5);
    sat.connect(out);
    beats((bar, t0) => {
      HITS.forEach((b, k) => {
        const t = t0 + b * BEAT;
        const f = mtof(ROOTS[bar % 4]);
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(f * 2, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
        const len = k === HITS.length - 1 ? 1.4 : 0.9;
        o.connect(env(ctx, t, 0.003, len, 1, sat));
        o.start(t); o.stop(t + len + 0.05);
      });
    });
  },
  Kick(ctx, out) {
    const n = noiseBuffer(ctx, 2, 5);
    beats((bar, t0) => { for (const b of HITS) kick(ctx, out, t0 + b * BEAT, { noise: n, f0: 180, f1: 55, decay: 0.2, click: 0.7 }); });
  },
  Clap(ctx, out) {
    const n = noiseBuffer(ctx, 2, 6);
    beats((bar, t0) => { for (const b of [1, 3]) clap(ctx, out, t0 + b * BEAT, { noise: n }); });
  },
  'Hi-hats'(ctx, out) {
    const n = noiseBuffer(ctx, 2, 7);
    const bright = filter(ctx, 'highshelf', 8000, 0.707, 6);
    bright.connect(out);
    beats((bar, t0) => {
      for (let s = 0; s < 16; s++) {
        const t = t0 + s * BEAT / 4;
        // trap-roffel aan het eind van elke 2 maten
        if (bar % 2 === 1 && s >= 12) {
          for (let k = 0; k < 3; k++) hat(ctx, bright, t + (k * BEAT) / 12, { noise: n, level: 0.5 + k * 0.2, freq: 8000 });
        } else if (s % 2 === 0 || bar >= 8) {
          hat(ctx, bright, t, { noise: n, level: s % 4 === 0 ? 1 : 0.6, freq: 8000 });
        }
      }
    });
  },
  'Open hat'(ctx, out) {
    const n = noiseBuffer(ctx, 2, 8);
    beats((bar, t0) => { if (bar >= 1) hat(ctx, out, t0 + 3.5 * BEAT, { noise: n, open: true, freq: 6500 }); });
  },
  Perc(ctx, out) {
    beats((bar, t0) => {
      for (const b of [0.75, 2.25, 3.25]) {
        const t = t0 + b * BEAT;
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = 1100;
        o.connect(env(ctx, t, 0.001, 0.06, 1, out));
        o.start(t); o.stop(t + 0.1);
      }
    });
  },
  'E-piano'(ctx, out) {
    const trem = ctx.createGain();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.5;
    const la = ctx.createGain();
    la.gain.value = 0.25;
    trem.gain.value = 0.75;
    lfo.connect(la).connect(trem.gain);
    lfo.start(0); lfo.stop(S.DURATION);
    trem.connect(out);
    beats((bar, t0) => {
      for (const [b, len] of [[0, 2.2], [2.5, 1.4]]) for (const m of CHORDS[bar % 4]) epianoNote(ctx, trem, t0 + b * BEAT, m, { dur: len * BEAT, level: 0.4 });
    });
  },
  Strings(ctx, out) {
    const lp = filter(ctx, 'lowpass', 1800);
    lp.connect(out);
    beats((bar, t0) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.5, t0 + 0.8);
      g.gain.setValueAtTime(0.5, t0 + BAR - 0.3);
      g.gain.linearRampToValueAtTime(0, t0 + BAR + 0.2);
      g.connect(lp);
      for (const m of CHORDS[bar % 4]) for (const det of [-9, 9]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(m + 12);
        o.detune.value = det;
        o.connect(g);
        o.start(t0); o.stop(t0 + BAR + 0.3);
      }
    });
    // vinylgekraak + 50 Hz brom van de oude sample
    const r = rng(9);
    for (let i = 0; i < 260; i++) {
      const t = r() * S.DURATION;
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 3000 + r() * 4000;
      o.connect(env(ctx, t, 0.0005, 0.004, 0.15 + r() * 0.3, out));
      o.start(t); o.stop(t + 0.01);
    }
    const hum = ctx.createOscillator();
    hum.frequency.value = 50;
    const hg = ctx.createGain();
    hg.gain.value = 0.06;
    hum.connect(hg).connect(out);
    hum.start(0); hum.stop(S.DURATION);
  },
  Rap(ctx, out) {
    const n = noiseBuffer(ctx, 3, 10);
    const r = rng(77);
    const CONS = ['s', null, 't', 'k', 's', 'z', null, 'p', 's', 't'];
    beats((bar, t0) => {
      if (!rapBar(bar)) return;
      const phrase = [1, 0.45, 0.85, 0.35, 1, 0.55, 0.9][bar % 7]; // wisselend volume
      for (let s = 0; s < 16; s++) {
        if ((s === 15) || (bar % 2 === 1 && s >= 12) || r() < 0.18) continue;
        syllable(ctx, out, t0 + s * BEAT / 4 + r() * 0.01, {
          noise: n, pitch: 120 + r() * 40, dur: BEAT / 4 * 0.85, vowel: Math.floor(r() * 5),
          cons: CONS[Math.floor(r() * CONS.length)], level: phrase * (s % 4 === 0 ? 1 : 0.8), sibilance: 3.5,
        });
      }
    });
  },
  'Ad-libs'(ctx, out) {
    const n = noiseBuffer(ctx, 2, 12);
    beats((bar, t0) => {
      if (bar < 1) return;
      const t = t0 + 3.25 * BEAT;
      syllable(ctx, out, t, { noise: n, pitch: 230, dur: 0.3, vowel: 2, cons: null, level: 1 });
      if (bar % 2) syllable(ctx, out, t + 0.35, { noise: n, pitch: 200, dur: 0.25, vowel: 3, cons: 'p', level: 0.8 });
    });
  },
  'Hook zang'(ctx, out) {
    beats((bar, t0) => {
      if (!hookBar(bar)) return;
      HOOK[bar % 4].forEach(([b, len, m], k) => voiceNote(ctx, out, t0 + b * BEAT, len * BEAT, m, { vowel: (bar + k) % 5, level: 0.9 }));
    });
  },
  'FX riser'(ctx, out) {
    const n = noiseBuffer(ctx, S.DURATION, 13);
    const src = ctx.createBufferSource();
    src.buffer = n;
    const bp = filter(ctx, 'bandpass', 200, 3);
    bp.frequency.setValueAtTime(200, 6 * BAR);
    bp.frequency.exponentialRampToValueAtTime(9000, 8 * BAR);
    bp.frequency.setValueAtTime(3000, 11 * BAR);
    bp.frequency.exponentialRampToValueAtTime(150, 12 * BAR);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, 0);
    g.gain.setValueAtTime(0, 6 * BAR);
    g.gain.linearRampToValueAtTime(1, 8 * BAR - 0.02);
    g.gain.linearRampToValueAtTime(0, 8 * BAR);
    g.gain.setValueAtTime(0.8, 11 * BAR);
    g.gain.linearRampToValueAtTime(0, 12 * BAR);
    src.connect(bp).connect(g).connect(out);
    src.start(0);
  },
};

const TARGET_PEAK = {
  '808': -0.3, Kick: -8, Clap: -10, 'Hi-hats': -3, 'Open hat': -16, Perc: -18,
  'E-piano': -14, Strings: -16, Rap: -5, 'Ad-libs': -12, 'Hook zang': -10, 'FX riser': -12,
};

export function render(onProgress) {
  return renderSong({
    duration: S.DURATION,
    channels: SONGS.hiphop.channels.map(name => ({ name, peak: TARGET_PEAK[name], render: (ctx, out) => RENDER[name](ctx, out) })),
  }, onProgress);
}
