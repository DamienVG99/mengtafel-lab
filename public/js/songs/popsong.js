// Demo-song 1: popsong, volledig in de browser gegenereerd.
// Er zitten bewust "fouten" in om mee te oefenen:
//  - Kick te heet opgenomen (piek ± -1 dBFS), shaker veel te zacht (± -26 dBFS)
//  - Gitaar met 50 Hz-brom, zang met laag gerommel (tik/plop, handling noise)
//  - Hi-hat relatief te hard
//  - Tom met veel overspraak van de rest van het drumstel (oefenen met de gate)
//  - "Zang live": heel wisselend van niveau – hard en zacht door elkaar (oefenen met compressie)

import { SONGS } from './index.js';
import { mtof, rng, noiseBuffer, env, noiseHit, diatonic as diatonicIn, renderSong } from './synth.js';

const SCALE = [9, 11, 0, 2, 4, 5, 7]; // A mineur
const diatonic = (m, steps) => diatonicIn(m, steps, SCALE);

const BPM = 100;
const BARS = 16;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const DURATION = BARS * BAR + 1.5;

// Am - F - C - G
const CHORDS = [
  { bass: 45, notes: [57, 60, 64] },
  { bass: 41, notes: [57, 60, 65] },
  { bass: 48, notes: [55, 60, 64] },
  { bass: 43, notes: [55, 59, 62] },
];
const MELODY = [
  [[0, 1.5, 76], [1.5, 0.5, 74], [2, 2, 72]],
  [[0, 1, 72], [1, 1, 74], [2, 2, 69]],
  [[0, 1.5, 67], [1.5, 0.5, 69], [2, 2, 72]],
  [[0, 1, 71], [1, 1, 74], [2, 1.75, 71]],
];
const beats = fn => { for (let bar = 0; bar < BARS; bar++) fn(bar, bar * BAR); };

const RENDER = {
  Kick(ctx, out) {
    const noise = noiseBuffer(ctx, 2, 1);
    beats((bar, t0) => {
      const hits = bar % 2 ? [0, 1.5, 2] : [0, 2, 2.75];
      for (const b of hits) {
        const t = t0 + b * BEAT;
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        o.connect(env(ctx, t, 0.002, 0.45, 1, out));
        o.start(t); o.stop(t + 0.5);
        noiseHit(ctx, noise, t, { type: 'highpass', freq: 3000, decay: 0.012, level: 0.4, dest: out });
      }
    });
  },
  Snare(ctx, out) {
    const noise = noiseBuffer(ctx, 2, 2);
    beats((bar, t0) => {
      for (const b of [1, 3]) {
        const t = t0 + b * BEAT;
        noiseHit(ctx, noise, t, { type: 'bandpass', freq: 1900, q: 0.7, decay: 0.2, level: 1, dest: out });
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(200, t);
        o.frequency.exponentialRampToValueAtTime(170, t + 0.08);
        o.connect(env(ctx, t, 0.001, 0.12, 0.6, out));
        o.start(t); o.stop(t + 0.2);
      }
    });
  },
  'Hi-hat'(ctx, out) {
    const noise = noiseBuffer(ctx, 2, 3);
    beats((bar, t0) => {
      for (let s = 0; s < 8; s++) {
        const open = s === 7 && bar % 2 === 1;
        noiseHit(ctx, noise, t0 + s * BEAT / 2, { type: 'highpass', freq: 7500, decay: open ? 0.25 : 0.05, level: s % 2 ? 0.6 : 1, dest: out });
      }
    });
  },
  Shaker(ctx, out) {
    const noise = noiseBuffer(ctx, 2, 4);
    beats((bar, t0) => {
      if (bar < 4) return;
      for (let s = 0; s < 16; s++) {
        noiseHit(ctx, noise, t0 + s * BEAT / 4, { type: 'bandpass', freq: 5500, q: 1.2, decay: 0.05, level: s % 4 === 2 ? 1 : 0.5, dest: out });
      }
    });
  },
  Percussie(ctx, out) {
    beats((bar, t0) => {
      if (bar < 4) return;
      for (const [b, f] of [[0.75, 330], [1.5, 250], [2.75, 330], [3.5, 250], [3.75, 250]]) {
        const t = t0 + b * BEAT;
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(f * 1.15, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
        o.connect(env(ctx, t, 0.001, 0.22, 1, out));
        o.start(t); o.stop(t + 0.3);
      }
    });
  },
  Bas(ctx, out) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 650; lp.Q.value = 3;
    lp.connect(out);
    beats((bar, t0) => {
      const root = CHORDS[bar % 4].bass;
      for (const [b, len, oct] of [[0, 0.7, 0], [0.75, 0.6, 0], [1.5, 0.45, 12], [2, 0.7, 0], [2.75, 0.45, 0], [3.5, 0.45, 12]]) {
        const t = t0 + b * BEAT;
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(root + oct);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + 0.01);
        g.gain.setTargetAtTime(0.6, t + 0.02, 0.1);
        g.gain.setTargetAtTime(0, t + len * BEAT, 0.02);
        o.connect(g).connect(lp);
        o.start(t); o.stop(t + len * BEAT + 0.2);
      }
    });
  },
  Toetsen(ctx, out) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1500;
    lp.connect(out);
    beats((bar, t0) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(1, t0 + 0.35);
      g.gain.setValueAtTime(1, t0 + BAR - 0.15);
      g.gain.linearRampToValueAtTime(0, t0 + BAR + 0.1);
      g.connect(lp);
      for (const n of CHORDS[bar % 4].notes) for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(n);
        o.detune.value = det;
        o.connect(g);
        o.start(t0); o.stop(t0 + BAR + 0.2);
      }
    });
  },
  Gitaar(ctx, out) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2600;
    lp.connect(out);
    beats((bar, t0) => {
      const notes = CHORDS[bar % 4].notes.map(n => n + 12);
      const pattern = [notes[0], notes[1], notes[2], notes[1], notes[0] + 12, notes[2], notes[1], notes[2]];
      pattern.forEach((n, s) => {
        const t = t0 + s * BEAT / 2;
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = mtof(n - 12);
        o.connect(env(ctx, t, 0.003, 0.35, 0.35, lp));
        o.start(t); o.stop(t + 0.4);
      });
    });
    // 50 Hz brom + harmonischen (oude versterker / aardlus)
    for (const [f, lvl] of [[50, 0.03], [100, 0.012], [150, 0.006]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = lvl;
      o.connect(g).connect(out);
      o.start(0); o.stop(DURATION);
    }
  },
  'Synth lead'(ctx, out) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3200;
    lp.connect(out);
    beats((bar, t0) => {
      if (bar >= 4 && bar < 12) return;
      const notes = CHORDS[bar % 4].notes;
      [notes[2] + 12, notes[1] + 12, notes[0] + 12, notes[1] + 12, notes[2] + 12, notes[2] + 14, notes[2] + 12, notes[1] + 12].forEach((n, s) => {
        const t = t0 + s * BEAT / 2;
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = mtof(n);
        o.connect(env(ctx, t, 0.005, 0.28, 0.5, lp));
        o.start(t); o.stop(t + 0.32);
      });
    });
  },
  Zang(ctx, out) { voice(ctx, out, { level: 0.95, rumble: true, startBar: 4 }); },
  Achtergrondzang(ctx, out) { voice(ctx, out, { harmony: -2, level: 0.8, startBar: 8 }); },
  'Zang live'(ctx, out) {
    // zanger die afwisselend fluistert en schreeuwt: verschillen van ruim 15 dB
    const DYN = [1, 0.16, 0.55, 0.12, 0.8, 0.2];
    voice(ctx, out, { level: 0.95, startBar: 4, transpose: -12, dyn: (bar, k) => DYN[(bar * 3 + k) % DYN.length] });
  },
  Tom(ctx, out) {
    // tom-fills aan het eind van elke 4 maten
    const noise = noiseBuffer(ctx, 2, 7);
    beats((bar, t0) => {
      if (bar % 4 !== 3) return;
      [[2, 190], [2.5, 170], [3, 140], [3.25, 120], [3.5, 105], [3.75, 95]].forEach(([b, f]) => {
        const t = t0 + b * BEAT;
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(f * 1.5, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
        o.connect(env(ctx, t, 0.002, 0.55, 1, out));
        o.start(t); o.stop(t + 0.6);
        noiseHit(ctx, noise, t, { type: 'bandpass', freq: 900, q: 0.8, decay: 0.06, level: 0.35, dest: out });
      });
    });
    // overspraak: de tom-microfoon hoort ook kick, snare en hi-hat (dof en zachter)
    const bleed = ctx.createGain();
    bleed.gain.value = 0.045;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2500;
    bleed.connect(lp).connect(out);
    RENDER.Kick(ctx, bleed);
    RENDER.Snare(ctx, bleed);
    RENDER['Hi-hat'](ctx, bleed);
  },
};

const VOWELS = [[800, 1150, 2900], [450, 800, 2830], [400, 2000, 2550], [350, 600, 2700]];

function voice(ctx, out, { harmony = 0, level = 1, rumble = false, startBar = 4, transpose = 0, dyn = null }) {
  beats((bar, t0) => {
    if (bar < startBar) return;
    MELODY[bar % 4].forEach(([b, len, note], k) => {
      const t = t0 + b * BEAT;
      const dur = len * BEAT;
      const m = (harmony ? diatonic(note, harmony) : note) + transpose;
      const lvl = level * (dyn ? dyn(bar, k) : 1);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(m);
      const vib = ctx.createOscillator();
      vib.frequency.value = 5.5;
      const vibAmt = ctx.createGain();
      vibAmt.gain.setValueAtTime(0, t);
      vibAmt.gain.linearRampToValueAtTime(mtof(m) * 0.012, t + dur);
      vib.connect(vibAmt).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(lvl, t + 0.06);
      g.gain.setValueAtTime(lvl, t + dur - 0.08);
      g.gain.linearRampToValueAtTime(0, t + dur);
      const [f1, f2, f3] = VOWELS[(bar + k) % VOWELS.length];
      for (const [f, q, a] of [[f1, 8, 1], [f2, 10, 0.5], [f3, 12, 0.25]]) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
        const ga = ctx.createGain();
        ga.gain.value = a * 3;
        o.connect(bp).connect(ga).connect(g);
      }
      g.connect(out);
      o.start(t); vib.start(t);
      o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    });
  });
  if (rumble) {
    // laag gerommel (microfoonstatief / wind) + plofklanken
    const noise = noiseBuffer(ctx, DURATION, 99);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 70; lp.Q.value = 1.5;
    const g = ctx.createGain();
    g.gain.value = 1.2;
    src.connect(lp).connect(g).connect(out);
    src.start(0);
    beats((bar, t0) => {
      if (bar < startBar || bar % 2) return;
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(60, t0);
      o.frequency.exponentialRampToValueAtTime(30, t0 + 0.15);
      o.connect(env(ctx, t0, 0.005, 0.2, 0.55, out));
      o.start(t0); o.stop(t0 + 0.25);
    });
  }
}

// Doelniveau (piek, dBFS) per spoor – bepaalt de "ruwe" opnameniveaus.
const TARGET_PEAK = {
  Kick: -1, Snare: -9, 'Hi-hat': -5, Shaker: -26, Percussie: -14, Bas: -10,
  Toetsen: -12, Gitaar: -11, 'Synth lead': -13, Zang: -13, Achtergrondzang: -17,
  Tom: -6, 'Zang live': -6,
};

export function render(onProgress) {
  return renderSong({
    duration: DURATION,
    channels: SONGS.popsong.channels.map(name => ({ name, peak: TARGET_PEAK[name], render: (ctx, out) => RENDER[name](ctx, out) })),
  }, onProgress);
}
