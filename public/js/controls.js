// Draaiknoppen, faders en meters voor de mengtafel.
import { faderPosToDb, dbToFaderPos, fmtDb, MIN_DB } from './mixstate.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SVGNS = 'http://www.w3.org/2000/svg';

function arcPath(cx, cy, r, a0, a1) {
  const p = a => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  const sweep = a1 > a0 ? 1 : 0;
  return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${large} ${sweep} ${x1.toFixed(2)},${y1.toFixed(2)}`;
}

/**
 * Draaiknop. Opties: min, max, value, def, log, bipolar, size, label, format(v),
 * toNorm/fromNorm (eigen schaal), step, color, onChange(v).
 */
export class Knob {
  constructor(o) {
    this.o = { size: 34, def: o.value, color: 'var(--knob-accent)', ...o };
    const { size } = this.o;
    this.el = document.createElement('div');
    this.el.className = 'knob' + (o.cls ? ' ' + o.cls : '');
    this.el.tabIndex = 0;
    this.el.setAttribute('role', 'slider');
    if (o.label) this.el.setAttribute('aria-label', o.label);
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('viewBox', '0 0 40 40');
    svg.innerHTML = `<path class="knob-track" d="${arcPath(20, 20, 16, -2.36, 2.36)}"/>
      <path class="knob-arc" stroke="${this.o.color}"/>
      <circle class="knob-body" cx="20" cy="20" r="11.5"/>
      <line class="knob-ptr" x1="20" y1="20" x2="20" y2="10"/>`;
    this.arc = svg.querySelector('.knob-arc');
    this.ptr = svg.querySelector('.knob-ptr');
    this.el.append(svg);
    if (o.label) {
      const l = document.createElement('div');
      l.className = 'knob-label';
      l.textContent = o.label;
      this.el.prepend(l);
    }
    this.valEl = document.createElement('div');
    this.valEl.className = 'knob-value';
    this.el.append(this.valEl);
    this.value = o.value;
    this._render();
    this._bind();
  }

  toNorm(v) {
    const { min, max, log, toNorm } = this.o;
    if (toNorm) return toNorm(v);
    return log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
  }
  fromNorm(n) {
    const { min, max, log, fromNorm, step } = this.o;
    n = clamp(n, 0, 1);
    let v = fromNorm ? fromNorm(n) : log ? min * Math.pow(max / min, n) : min + n * (max - min);
    if (step) v = Math.round(v / step) * step;
    return v;
  }

  set(v, fire = false) {
    this.value = v;
    this._render();
    if (fire) this.o.onChange?.(v);
  }

  setDisabled(d) { this.el.classList.toggle('disabled', !!d); }

  _render() {
    const n = clamp(this.toNorm(this.value), 0, 1);
    const a = -2.36 + n * 4.72;
    const a0 = this.o.bipolar ? 0 : -2.36;
    this.arc.setAttribute('d', Math.abs(a - a0) < 0.01 ? '' : arcPath(20, 20, 16, Math.min(a0, a), Math.max(a0, a)));
    this.ptr.setAttribute('transform', `rotate(${(a * 180) / Math.PI} 20 20)`);
    this.valEl.textContent = this.o.format ? this.o.format(this.value) : Math.round(this.value);
    this.el.setAttribute('aria-valuetext', this.valEl.textContent);
  }

  _bind() {
    let startY = 0, startN = 0, dragging = false;
    this.el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || this.o.readonly?.()) return;
      dragging = true;
      startY = e.clientY;
      startN = this.toNorm(this.value);
      this.el.setPointerCapture(e.pointerId);
      this.el.classList.add('active');
      e.preventDefault();
    });
    this.el.addEventListener('pointermove', e => {
      if (!dragging) return;
      const range = e.shiftKey ? 800 : 160;
      const v = this.fromNorm(startN + (startY - e.clientY) / range);
      if (v !== this.value) this.set(v, true);
    });
    const end = () => { dragging = false; this.el.classList.remove('active'); };
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', end);
    this.el.addEventListener('dblclick', () => { if (!this.o.readonly?.()) this.set(this.o.def, true); });
    this.el.addEventListener('wheel', e => {
      if (this.o.readonly?.()) return;
      e.preventDefault();
      const step = (e.shiftKey ? 0.005 : 0.025) * (e.deltaY < 0 ? 1 : -1);
      this.set(this.fromNorm(this.toNorm(this.value) + step), true);
    }, { passive: false });
    this.el.addEventListener('keydown', e => {
      if (this.o.readonly?.()) return;
      const d = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02 }[e.key];
      if (d) { e.preventDefault(); this.set(this.fromNorm(this.toNorm(this.value) + d), true); }
    });
  }
}

// Schaal voor sends: zelfde curve als een fader (-∞ … +10 dB).
export const sendScale = {
  toNorm: dbToFaderPos,
  fromNorm: n => { const db = faderPosToDb(n); return db <= MIN_DB ? MIN_DB : Math.round(db * 2) / 2; },
  format: v => fmtDb(v, v > -10 ? 1 : 0),
};

const FADER_TICKS = [10, 5, 0, -5, -10, -20, -30, -40, -60, MIN_DB];

/** Verticale fader in dB. */
export class Fader {
  constructor({ value = 0, onChange, readonly, master = false }) {
    this.onChange = onChange;
    this.readonly = readonly;
    this.el = document.createElement('div');
    this.el.className = 'fader' + (master ? ' master' : '');
    this.el.tabIndex = 0;
    this.el.setAttribute('role', 'slider');
    this.el.setAttribute('aria-label', 'Fader');
    const scale = document.createElement('div');
    scale.className = 'fader-scale';
    for (const t of FADER_TICKS) {
      const tick = document.createElement('span');
      tick.style.bottom = dbToFaderPos(t) * 100 + '%';
      tick.textContent = t <= MIN_DB ? '∞' : t > 0 ? '+' + t : t;
      if (t === 0) tick.className = 'zero';
      scale.append(tick);
    }
    this.track = document.createElement('div');
    this.track.className = 'fader-track';
    this.cap = document.createElement('div');
    this.cap.className = 'fader-cap';
    this.track.append(this.cap);
    this.el.append(scale, this.track);
    this.value = value;
    this._render();
    this._bind();
  }

  set(db, fire = false) {
    this.value = db;
    this._render();
    if (fire) this.onChange?.(db);
  }

  _render() {
    this.cap.style.bottom = `calc(${dbToFaderPos(this.value) * 100}% - 14px)`;
    this.el.setAttribute('aria-valuetext', fmtDb(this.value) + ' dB');
  }

  _bind() {
    let dragging = false, grabOffset = 0;
    const posFromEvent = e => {
      const r = this.track.getBoundingClientRect();
      return clamp(1 - (e.clientY - r.top - grabOffset) / r.height, 0, 1);
    };
    const toDb = p => { const db = faderPosToDb(p); return db <= MIN_DB ? MIN_DB : Math.round(db * 10) / 10; };
    this.el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || this.readonly?.()) return;
      dragging = true;
      this.el.setPointerCapture(e.pointerId);
      const capRect = this.cap.getBoundingClientRect();
      if (e.clientY >= capRect.top && e.clientY <= capRect.bottom) {
        grabOffset = e.clientY - (capRect.top + capRect.height / 2);
      } else {
        grabOffset = 0;
        this.set(toDb(posFromEvent(e)), true);
      }
      e.preventDefault();
    });
    this.el.addEventListener('pointermove', e => {
      if (!dragging) return;
      const db = toDb(posFromEvent(e));
      if (db !== this.value) this.set(db, true);
    });
    const end = () => (dragging = false);
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', end);
    this.el.addEventListener('dblclick', () => { if (!this.readonly?.()) this.set(0, true); });
    this.el.addEventListener('wheel', e => {
      if (this.readonly?.()) return;
      e.preventDefault();
      const p = dbToFaderPos(this.value) + (e.deltaY < 0 ? 0.01 : -0.01);
      this.set(toDb(p), true);
    }, { passive: false });
    this.el.addEventListener('keydown', e => {
      if (this.readonly?.()) return;
      const d = { ArrowUp: 0.01, ArrowDown: -0.01, PageUp: 0.05, PageDown: -0.05 }[e.key];
      if (d) { e.preventDefault(); this.set(toDb(dbToFaderPos(this.value) + d), true); }
    });
  }
}

/** LED-meter op een canvas. Schaal -60 … 0 dBFS, clip-lampje apart. */
export class Meter {
  constructor(width = 8, count = 1) {
    this.count = count;
    this.el = document.createElement('div');
    this.el.className = 'meter';
    this.clip = document.createElement('div');
    this.clip.className = 'clip-led';
    this.clip.title = 'Clip: het signaal is te hard (boven 0 dBFS)';
    this.canvas = document.createElement('canvas');
    this.canvas.width = width * count + (count - 1) * 2;
    this.el.append(this.clip, this.canvas);
    this.levels = new Array(count).fill(MIN_DB);
    this.holds = new Array(count).fill({ v: MIN_DB, t: 0 });
    this.clipUntil = 0;
    this.barW = width;
  }

  update(dbs, now) {
    const h = this.canvas.clientHeight;
    if (h && this.canvas.height !== h * 2) this.canvas.height = h * 2;
    const H = this.canvas.height;
    const g = this.canvas.getContext('2d');
    g.clearRect(0, 0, this.canvas.width, H);
    const norm = db => clamp((db + 60) / 60, 0, 1);
    dbs.forEach((db, i) => {
      // snel omhoog, langzaam terugvallen (zoals een echte PPM)
      const fall = this.levels[i] - 0.35;
      this.levels[i] = Math.max(db, fall);
      if (this.levels[i] > this.holds[i].v || now - this.holds[i].t > 1500) this.holds[i] = { v: this.levels[i], t: now };
      if (db >= -0.01) this.clipUntil = now + 1500;
      const x = i * (this.barW + 2);
      const segs = 30;
      const lit = norm(this.levels[i]) * segs;
      for (let s = 0; s < segs; s++) {
        const segDb = -60 + (s / segs) * 60;
        const on = s < lit;
        g.fillStyle = segDb >= -6 ? (on ? '#ff4d4d' : '#3a1d1d') : segDb >= -18 ? (on ? '#ffd23f' : '#3a341c') : on ? '#3ddc84' : '#17321f';
        const y = H - ((s + 1) / segs) * H;
        g.fillRect(x, y + 1, this.barW, H / segs - 2);
      }
      const hy = H - norm(this.holds[i].v) * H;
      if (this.holds[i].v > -60) { g.fillStyle = '#fff'; g.fillRect(x, hy, this.barW, 2); }
    });
    this.clip.classList.toggle('on', now < this.clipUntil);
  }
}
