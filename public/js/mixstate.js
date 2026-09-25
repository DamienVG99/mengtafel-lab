// Gedeeld tussen browser en worker: de opbouw van een mengstand.
export const NUM_CHANNELS = 32;
export const MIN_DB = -90; // staat voor -∞

export function defaultChannel(name = '', faderDb = 0) {
  return {
    name,
    gain: 0, phase: false,
    hpfOn: false, hpfFreq: 80,
    gateOn: false, gateThr: -40, gateRange: -60, gateRelease: 0.15,
    eqOn: true,
    lowGain: 0, lowFreq: 120,
    midGain: 0, midFreq: 1000, midQ: 1,
    highGain: 0, highFreq: 8000,
    compOn: false, compThr: -20, compRatio: 4, compMakeup: 0,
    sendRev: MIN_DB, sendDly: MIN_DB,
    pan: 0, mute: false, solo: false,
    fader: faderDb,
  };
}

export function defaultState(names = [], faderDb = 0) {
  return {
    channels: Array.from({ length: NUM_CHANNELS }, (_, i) => defaultChannel(names[i] || '', faderDb)),
    fx: { revReturn: 0, dlyReturn: 0, dlyTime: 0.45, dlyFeedback: 0.3 },
    master: { fader: 0 },
  };
}

// Vult ontbrekende velden aan (bijv. bij oudere opgeslagen mixen).
export function normalizeState(s, names = [], faderDb = 0) {
  const base = defaultState(names, faderDb);
  if (!s || typeof s !== 'object') return base;
  const out = {
    channels: base.channels.map((d, i) => ({ ...d, ...(s.channels?.[i] || {}) })),
    fx: { ...base.fx, ...(s.fx || {}) },
    master: { ...base.master, ...(s.master || {}) },
  };
  out.channels.forEach((c, i) => { if (!c.name) c.name = names[i] || ''; });
  return out;
}

export const dbToGain = db => (db <= MIN_DB + 0.5 ? 0 : Math.pow(10, db / 20));
export const gainToDb = g => (g <= 0.0000316 ? MIN_DB : 20 * Math.log10(g));

// Faderpositie (0..1) <-> dB, ongeveer zoals op een digitale mengtafel.
const FADER_POINTS = [[0, MIN_DB], [0.05, -60], [0.25, -30], [0.5, -10], [0.75, 0], [1, 10]];
export function faderPosToDb(p) {
  p = Math.min(1, Math.max(0, p));
  if (p <= 0.001) return MIN_DB;
  for (let i = 1; i < FADER_POINTS.length; i++) {
    const [p1, d1] = FADER_POINTS[i];
    if (p <= p1) {
      const [p0, d0] = FADER_POINTS[i - 1];
      return d0 + ((p - p0) / (p1 - p0)) * (d1 - d0);
    }
  }
  return 10;
}
export function dbToFaderPos(db) {
  if (db <= MIN_DB + 0.5) return 0;
  for (let i = 1; i < FADER_POINTS.length; i++) {
    const [p1, d1] = FADER_POINTS[i];
    if (db <= d1) {
      const [p0, d0] = FADER_POINTS[i - 1];
      return p0 + ((db - d0) / (d1 - d0)) * (p1 - p0);
    }
  }
  return 1;
}

export function fmtDb(db, digits = 1) {
  if (db == null || Number.isNaN(db)) return '–';
  if (db <= MIN_DB + 0.5) return '-∞';
  const v = db.toFixed(digits);
  return (db > 0 ? '+' : '') + v;
}
