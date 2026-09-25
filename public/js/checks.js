// Automatische controles voor opdrachten. Wordt zowel in de browser (live feedback)
// als in de worker (score bij opslaan) gebruikt.
import { MIN_DB, fmtDb } from './mixstate.js';

export const CHECK_TYPES = {
  fader:       { label: 'Fader-stand',                      unit: 'dB',   channel: true, range: true, min: -10, max: 0 },
  gain:        { label: 'Gain (ingangsversterking)',        unit: 'dB',   channel: true, range: true, min: -6, max: 6 },
  pan:         { label: 'Panning (L = -100, R = +100)',     unit: '',     channel: true, range: true, min: -100, max: -30 },
  mute:        { label: 'Mute aan/uit',                     unit: '',     channel: true, bool: true },
  phase:       { label: 'Fase omgedraaid (Ø) aan/uit',      unit: '',     channel: true, bool: true },
  hpf:         { label: 'Low cut (HPF) aan, frequentie',    unit: 'Hz',   channel: true, range: true, min: 60, max: 200 },
  eq_low:      { label: 'EQ laag (gain)',                   unit: 'dB',   channel: true, range: true, min: -6, max: -2 },
  eq_mid:      { label: 'EQ mid (gain)',                    unit: 'dB',   channel: true, range: true, min: -6, max: -2 },
  eq_high:     { label: 'EQ hoog (gain)',                   unit: 'dB',   channel: true, range: true, min: 2, max: 6 },
  eq_mid_freq: { label: 'EQ mid (frequentie, mid-gain ≠ 0)', unit: 'Hz',  channel: true, range: true, min: 200, max: 500 },
  eq_mid_q:    { label: 'EQ mid (Q / breedte, mid-gain ≠ 0)', unit: '',  channel: true, range: true, min: 3, max: 8 },
  gate:        { label: 'Gate aan, threshold',              unit: 'dB',   channel: true, range: true, min: -30, max: -12 },
  comp:        { label: 'Compressor aan, threshold',        unit: 'dB',   channel: true, range: true, min: -30, max: -10 },
  comp_ratio:  { label: 'Compressor aan, ratio',            unit: ':1',   channel: true, range: true, min: 2, max: 6 },
  comp_gr:     { label: 'Gemeten gain reduction compressor', unit: 'dB',  channel: true, range: true, min: 3, max: 10 },
  send_rev:    { label: 'Send naar galm (FX 1)',            unit: 'dB',   channel: true, range: true, min: -25, max: 10 },
  send_dly:    { label: 'Send naar delay (FX 2)',           unit: 'dB',   channel: true, range: true, min: -25, max: 10 },
  peak:        { label: 'Gemeten piek vóór fader (gain staging)', unit: 'dBFS', channel: true, range: true, min: -18, max: -6 },
  relative:    { label: 'Fader t.o.v. ander kanaal (verschil)',   unit: 'dB',   channel: true, channel2: true, range: true, min: 3, max: 20 },
  master_peak: { label: 'Masterniveau (piek)',              unit: 'dBFS', range: true, min: -12, max: -1 },
  no_clip:     { label: 'Master clipt niet',                unit: '' },
};

const num = v => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));

function inRange(v, c) {
  if (v == null) return false;
  const min = num(c.min), max = num(c.max);
  if (min != null && v < min - 1e-6) return false;
  if (max != null && v > max + 1e-6) return false;
  return true;
}

function rangeText(c, unit) {
  const min = num(c.min), max = num(c.max);
  const u = unit ? ' ' + unit : '';
  if (min != null && max != null) return `tussen ${min} en ${max}${u}`;
  if (min != null) return `minimaal ${min}${u}`;
  if (max != null) return `maximaal ${max}${u}`;
  return '';
}

export function describeCheck(c, names = []) {
  if (c.label) return c.label;
  const t = CHECK_TYPES[c.type];
  if (!t) return 'Onbekende controle';
  const chName = n => `kanaal ${n}${names[n - 1] ? ' (' + names[n - 1] + ')' : ''}`;
  let s = t.label;
  if (t.channel) s = `${chName(c.channel)}: ${s.toLowerCase()}`;
  if (t.channel2) s += ` ${chName(c.channel2)}`;
  if (t.bool) s += c.value ? ' → aan' : ' → uit';
  if (t.range) s += ' ' + rangeText(c, t.unit);
  if (c.type === 'no_clip') s += ' (20 s luisteren zonder clippen)';
  return s;
}

function fmtVal(type, v) {
  if (v == null) return 'nog niet gemeten';
  const unit = CHECK_TYPES[type]?.unit || '';
  if (unit === 'dB' || unit === 'dBFS') return fmtDb(v) + ' ' + unit;
  if (unit === 'Hz') return Math.round(v) + ' Hz';
  if (unit === ':1') return (Math.round(v * 10) / 10) + ':1';
  return String(Math.round(v * 10) / 10);
}

export function evaluateCheck(c, state, metrics) {
  const ch = state?.channels?.[(c.channel || 1) - 1];
  const m = metrics?.channels?.[(c.channel || 1) - 1];
  let value = null, pass = false, info = '';
  const t = CHECK_TYPES[c.type];
  if (!t) return { id: c.id, pass: false, info: 'onbekend' };
  if (t.channel && !ch) return { id: c.id, pass: false, info: 'kanaal bestaat niet' };
  switch (c.type) {
    case 'fader': value = ch.fader; pass = inRange(value, c); break;
    case 'gain': value = ch.gain; pass = inRange(value, c); break;
    case 'pan': value = Math.round(ch.pan * 100); pass = inRange(value, c); info = `nu ${value}`; break;
    case 'mute': pass = !!ch.mute === !!c.value; info = ch.mute ? 'nu: aan' : 'nu: uit'; break;
    case 'phase': pass = !!ch.phase === !!c.value; info = ch.phase ? 'nu: Ø aan' : 'nu: Ø uit'; break;
    case 'eq_mid_q': {
      const active = ch.eqOn && Math.abs(ch.midGain) >= 0.5;
      value = active ? ch.midQ : null;
      pass = active && inRange(value, c);
      info = active ? `nu Q ${value.toFixed(1)}` : 'mid-band staat op 0 dB of EQ staat uit';
      break;
    }
    case 'hpf': value = ch.hpfOn ? ch.hpfFreq : null; pass = ch.hpfOn && inRange(value, c); info = ch.hpfOn ? `nu ${Math.round(value)} Hz` : 'low cut staat uit'; break;
    case 'eq_low': value = ch.eqOn ? ch.lowGain : 0; pass = inRange(value, c); break;
    case 'eq_mid': value = ch.eqOn ? ch.midGain : 0; pass = inRange(value, c); break;
    case 'eq_high': value = ch.eqOn ? ch.highGain : 0; pass = inRange(value, c); break;
    case 'eq_mid_freq': {
      const active = ch.eqOn && Math.abs(ch.midGain) >= 0.5;
      value = active ? ch.midFreq : null;
      pass = active && inRange(value, c);
      info = active ? `nu ${Math.round(value)} Hz (${fmtDb(ch.midGain)} dB)` : 'mid-band staat op 0 dB of EQ staat uit';
      break;
    }
    case 'gate': value = ch.gateOn ? ch.gateThr : null; pass = ch.gateOn && inRange(value, c); info = ch.gateOn ? `nu ${fmtDb(value)} dB` : 'gate staat uit'; break;
    case 'comp_ratio': value = ch.compOn ? ch.compRatio : null; pass = ch.compOn && inRange(value, c); info = ch.compOn ? `nu ${fmtVal('comp_ratio', value)}` : 'compressor staat uit'; break;
    case 'comp_gr': {
      value = ch.compOn ? m?.gr ?? null : null;
      pass = value != null && inRange(value, c);
      info = !ch.compOn ? 'compressor staat uit' : value == null ? 'nog niet gemeten: speel het nummer af' : `nu max. ${value.toFixed(1)} dB gain reduction`;
      break;
    }
    case 'comp': value = ch.compOn ? ch.compThr : null; pass = ch.compOn && inRange(value, c); info = ch.compOn ? `nu ${fmtDb(value)} dB` : 'compressor staat uit'; break;
    case 'send_rev': value = ch.sendRev; pass = inRange(value, c); break;
    case 'send_dly': value = ch.sendDly; pass = inRange(value, c); break;
    case 'peak': value = m?.peak ?? null; pass = value != null && value > MIN_DB && inRange(value, c); break;
    case 'relative': {
      const ch2 = state?.channels?.[(c.channel2 || 1) - 1];
      if (!ch2) return { id: c.id, pass: false, info: 'kanaal bestaat niet' };
      value = ch.fader - ch2.fader; pass = inRange(value, c); break;
    }
    case 'master_peak': value = metrics?.masterPeak ?? null; pass = value != null && value > MIN_DB && inRange(value, c); break;
    case 'no_clip': {
      const played = metrics?.recentPlay || 0;
      pass = played >= 20 && (metrics?.masterClips || 0) === 0;
      info = played < 20 ? `nog ${Math.ceil(20 - played)} s luisteren` : (pass ? 'geen clipping' : `${metrics.masterClips}× geclipt`);
      break;
    }
  }
  if (!info && t.range) info = 'nu ' + fmtVal(c.type, value);
  return { id: c.id, pass: !!pass, info };
}

export function evaluateChecks(checks, state, metrics) {
  const results = (checks || []).map(c => evaluateCheck(c, state, metrics));
  return { results, score: results.filter(r => r.pass).length, max: results.length };
}

// Schoont een controle op die van de docent komt.
export function sanitizeCheck(c, i) {
  if (!c || !CHECK_TYPES[c.type]) return null;
  const t = CHECK_TYPES[c.type];
  const out = { id: String(c.id || 'c' + (i + 1)).slice(0, 20), type: c.type };
  if (t.channel) out.channel = Math.min(32, Math.max(1, parseInt(c.channel) || 1));
  if (t.channel2) out.channel2 = Math.min(32, Math.max(1, parseInt(c.channel2) || 1));
  if (t.range) { out.min = num(c.min); out.max = num(c.max); }
  if (t.bool) out.value = !!c.value;
  if (c.label) out.label = String(c.label).slice(0, 200);
  return out;
}
