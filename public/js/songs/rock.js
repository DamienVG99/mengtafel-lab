// Demo-song 2: rockband live (E mineur, 130 bpm).
// Bewuste problemen:
//  - Zang: rondzingen (feedback) rond 2500 Hz dat af en toe aanzwelt
//  - Snare: "doosklank" rond 500 Hz
//  - Tom 1 en Tom 2: veel overspraak van de rest van het drumstel (gate)
//  - Overheads: veel te schel (te veel hoog)
//  - Gitaar L en R: dubbele partij, klinkt pas breed als je ze uit elkaar pant
import { SONGS } from './index.js';
import { timeline, mtof, rng, noiseBuffer, env, filter, noiseHit, kick, snare, tom, hat, crash, voiceNote, distortion, renderSong } from './synth.js';

const S = timeline(130, 16, 2);
const { BEAT, BAR, beats } = S;

// E5 – C5 – G5 – D5 (powerchords)
const ROOTS = [40, 48, 43, 50];
const MELODY = [
  [[0, 1, 67], [1, 1, 66], [2, 2, 64]],
  [[0, 1, 64], [1, 1, 67], [2, 2, 67]],
  [[0, 1.5, 71], [1.5, 0.5, 69], [2, 2, 67]],
  [[0, 1, 69], [1, 1, 67], [2, 1.75, 66]],
];
const vocalBar = bar => (bar >= 4 && bar < 12) || bar >= 14;

function drumKit(ctx, out, { kickL = 1, snareL = 1, hatL = 1, cymbals = 0 } = {}) {
  const n = noiseBuffer(ctx, 3, 11);
  beats((bar, t0) => {
    const fill = bar % 4 === 3;
    for (const b of fill ? [0, 1.5] : [0, 1.5, 2.5]) kick(ctx, out, t0 + b * BEAT, { level: kickL, noise: n, f0: 130, f1: 50, decay: 0.35 });
    for (const b of fill ? [1] : [1, 3]) snare(ctx, out, t0 + b * BEAT, { noise: n, level: snareL, box: 0.9, tone: 200 });
    for (let s = 0; s < (fill ? 4 : 8); s++) hat(ctx, out, t0 + s * BEAT / 2, { noise: n, level: hatL * (s % 2 ? 0.55 : 0.9) });
    if (cymbals && bar % 4 === 0) crash(ctx, out, t0, { noise: n, level: cymbals });
  });
}

function toms(ctx, out, which, level = 1) {
  const n = noiseBuffer(ctx, 2, 12 + which);
  beats((bar, t0) => {
    if (bar % 4 !== 3) return;
    const hits = which === 1 ? [[2, 200], [2.25, 200], [2.5, 185]] : [[2.75, 120], [3, 110], [3.25, 105], [3.5, 100], [3.75, 95]];
    for (const [b, f] of hits) tom(ctx, out, t0 + b * BEAT, f, { noise: n, level, decay: which === 1 ? 0.4 : 0.6 });
  });
}

function guitar(ctx, out, { seed = 1, detune = 0 }) {
  const drive = distortion(ctx, 18);
  const hp = filter(ctx, 'highpass', 90);
  const cab = filter(ctx, 'lowpass', 4200, 0.8);
  const mid = filter(ctx, 'peaking', 1300, 1, 4);
  drive.connect(hp).connect(mid).connect(cab).connect(out);
  const r = rng(seed);
  beats((bar, t0) => {
    const root = ROOTS[bar % 4];
    const chorus = bar >= 8 && bar < 12;
    const hits = chorus ? [[0, 2], [2, 1.5], [3.5, 0.5]] : Array.from({ length: 8 }, (_, s) => [s / 2, 0.4]);
    for (const [b, len] of hits) {
      const t = t0 + b * BEAT + r() * 0.008;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.004);
      g.gain.setTargetAtTime(chorus ? 0.35 : 0.05, t + 0.01, chorus ? 0.8 : 0.06);
      g.gain.setTargetAtTime(0, t + len * BEAT, 0.02);
      g.connect(drive);
      for (const iv of [0, 7, 12]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(root + iv);
        o.detune.value = detune + (r() - 0.5) * 6;
        o.connect(g);
        o.start(t); o.stop(t + len * BEAT + 0.15);
      }
    }
  });
}

function vocal(ctx, out, { harmony = false, level = 1 } = {}) {
  beats((bar, t0) => {
    if (!vocalBar(bar) || (harmony && !(bar >= 8 && bar < 12))) return;
    MELODY[bar % 4].forEach(([b, len, note], k) => {
      voiceNote(ctx, out, t0 + b * BEAT, len * BEAT, harmony ? note - 5 : note, { level: level * (bar >= 8 && bar < 12 ? 1 : 0.7), vowel: (bar + k) % 5, bright: 1.6 });
    });
  });
}

const RENDER = {
  Kick(ctx, out) {
    const n = noiseBuffer(ctx, 2, 1);
    beats((bar, t0) => {
      for (const b of bar % 4 === 3 ? [0, 1.5] : [0, 1.5, 2.5]) kick(ctx, out, t0 + b * BEAT, { noise: n, f0: 130, f1: 50, decay: 0.35 });
    });
  },
  Snare(ctx, out) {
    const n = noiseBuffer(ctx, 2, 2);
    beats((bar, t0) => {
      for (const b of bar % 4 === 3 ? [1] : [1, 3]) snare(ctx, out, t0 + b * BEAT, { noise: n, box: 0.9, tone: 200 });
    });
  },
  'Hi-hat'(ctx, out) {
    const n = noiseBuffer(ctx, 2, 3);
    beats((bar, t0) => {
      for (let s = 0; s < (bar % 4 === 3 ? 4 : 8); s++) hat(ctx, out, t0 + s * BEAT / 2, { noise: n, level: s % 2 ? 0.55 : 0.9 });
    });
  },
  'Tom 1'(ctx, out) {
    toms(ctx, out, 1);
    const bleed = ctx.createGain();
    bleed.gain.value = 0.05;
    bleed.connect(filter(ctx, 'lowpass', 2500)).connect(out);
    drumKit(ctx, bleed, { hatL: 1.2 });
  },
  'Tom 2'(ctx, out) {
    toms(ctx, out, 2);
    const bleed = ctx.createGain();
    bleed.gain.value = 0.05;
    bleed.connect(filter(ctx, 'lowpass', 2000)).connect(out);
    drumKit(ctx, bleed, { kickL: 1.3 });
  },
  Overheads(ctx, out) {
    // hele drumstel van boven, met veel te veel hoog
    const harsh = filter(ctx, 'highshelf', 5000, 0.707, 12);
    harsh.connect(out);
    drumKit(ctx, harsh, { kickL: 0.25, snareL: 0.5, hatL: 0.6, cymbals: 1 });
    const t = ctx.createGain();
    t.gain.value = 0.3;
    t.connect(harsh);
    toms(ctx, t, 1); toms(ctx, t, 2);
  },
  Bas(ctx, out) {
    const lp = filter(ctx, 'lowpass', 900, 1.5);
    const d = distortion(ctx, 3);
    d.connect(lp).connect(out);
    beats((bar, t0) => {
      const root = ROOTS[bar % 4] - 12;
      for (let s = 0; s < 8; s++) {
        const t = t0 + s * BEAT / 2;
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(root);
        o.connect(env(ctx, t, 0.005, 0.32, 0.8, d));
        o.start(t); o.stop(t + 0.36);
      }
    });
  },
  'Gitaar L'(ctx, out) { guitar(ctx, out, { seed: 21, detune: -4 }); },
  'Gitaar R'(ctx, out) { guitar(ctx, out, { seed: 22, detune: 5 }); },
  'Gitaar solo'(ctx, out) {
    const drive = distortion(ctx, 30);
    const cab = filter(ctx, 'lowpass', 5000, 0.8);
    drive.connect(filter(ctx, 'highpass', 200)).connect(cab).connect(out);
    const r = rng(33);
    const pent = [64, 67, 69, 71, 74, 76, 79, 81];
    beats((bar, t0) => {
      if (bar < 12) return;
      let s = 0;
      while (s < 8) {
        const len = r() < 0.3 ? 2 : 1;
        const t = t0 + s * BEAT / 2;
        const note = pent[Math.floor(r() * pent.length)];
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(mtof(note - 1), t);
        o.frequency.linearRampToValueAtTime(mtof(note), t + 0.05);
        const vib = ctx.createOscillator();
        vib.frequency.value = 6;
        const va = ctx.createGain();
        va.gain.value = mtof(note) * 0.01;
        vib.connect(va).connect(o.frequency);
        o.connect(env(ctx, t, 0.005, len * BEAT / 2 + 0.2, 0.5, drive));
        o.start(t); vib.start(t);
        o.stop(t + len * BEAT / 2 + 0.3); vib.stop(t + len * BEAT / 2 + 0.3);
        s += len;
      }
    });
  },
  Zang(ctx, out) {
    vocal(ctx, out);
    // rondzingen: een pieptoon rond 2500 Hz die af en toe aanzwelt
    const o = ctx.createOscillator();
    o.frequency.value = 2480;
    const wob = ctx.createOscillator();
    wob.frequency.value = 0.7;
    const wa = ctx.createGain();
    wa.gain.value = 6;
    wob.connect(wa).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0, 0);
    for (const [start, end] of [[5, 7.5], [9.5, 11.5], [14, 16]]) {
      g.gain.setValueAtTime(0.06, start * BAR);
      g.gain.linearRampToValueAtTime(1.1, end * BAR - 0.2);
      g.gain.linearRampToValueAtTime(0.06, end * BAR);
    }
    o.connect(g).connect(out);
    o.start(0); wob.start(0);
    o.stop(S.DURATION); wob.stop(S.DURATION);
  },
  Backing(ctx, out) { vocal(ctx, out, { harmony: true, level: 0.9 }); },
  Publiek(ctx, out) {
    // geroezemoes van het publiek + gejuich aan het eind
    const n = noiseBuffer(ctx, S.DURATION, 44);
    const src = ctx.createBufferSource();
    src.buffer = n;
    const bp = filter(ctx, 'bandpass', 700, 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25, 0);
    g.gain.setValueAtTime(0.25, 14 * BAR);
    g.gain.linearRampToValueAtTime(1, 15.5 * BAR);
    g.gain.linearRampToValueAtTime(0.5, S.DURATION);
    src.connect(bp).connect(g).connect(out);
    src.start(0);
    const r = rng(45);
    for (let i = 0; i < 90; i++) {
      const t = 14.5 * BAR + r() * (1.8 * BAR);
      noiseHit(ctx, n, t, { type: 'bandpass', freq: 1200 + r() * 900, q: 1.5, decay: 0.03, level: 0.5 + r() * 0.5, dest: out });
    }
  },
};

const TARGET_PEAK = {
  Kick: -6, Snare: -8, 'Hi-hat': -14, 'Tom 1': -6, 'Tom 2': -5, Overheads: -7, Bas: -9,
  'Gitaar L': -10, 'Gitaar R': -10, 'Gitaar solo': -9, Zang: -6, Backing: -14, Publiek: -18,
};

export function render(onProgress) {
  return renderSong({
    duration: S.DURATION,
    channels: SONGS.rock.channels.map(name => ({ name, peak: TARGET_PEAK[name], render: (ctx, out) => RENDER[name](ctx, out) })),
  }, onProgress);
}
