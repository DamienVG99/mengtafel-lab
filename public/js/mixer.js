import { api, h, toast } from './api.js';
import { MixerEngine } from './engine.js';
import { Knob, Fader, Meter, sendScale } from './controls.js';
import { NUM_CHANNELS, MIN_DB, defaultState, normalizeState, fmtDb } from './mixstate.js';
import { evaluateChecks, describeCheck } from './checks.js';
import { songChannels } from './songs/index.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const assignmentId = params.get('opdracht');
const mixId = params.get('mix');

let data, mode, engine, state, startState, names, hasAudio = [];
let locked = false;
let sel = 0;
const strips = [];
let detail = {};
let master = {};

const isLocked = () => locked;

// ---------------- metingen (voor de automatische controles) ----------------
const PEAK_WINDOW = 10;  // seconden
const CLIP_WINDOW = 20;
let playClock = 0;       // totaal afgespeelde tijd in deze sessie
let liveMetrics = false; // pas "live" zodra er afgespeeld is
let savedMetrics = null;
const peakHist = Array.from({ length: NUM_CHANNELS }, () => []);
const grHist = Array.from({ length: NUM_CHANNELS }, () => []);
let masterHist = [];
let clipTimes = [];

function pushHist(hist, v) {
  const bucket = Math.floor(playClock * 4);
  const last = hist[hist.length - 1];
  if (last && last.b === bucket) last.v = Math.max(last.v, v);
  else hist.push({ b: bucket, v });
  while (hist.length && hist[0].b < bucket - PEAK_WINDOW * 4) hist.shift();
}
const histMax = hist => (hist.length ? Math.max(...hist.map(x => x.v)) : null);

function currentMetrics() {
  if (!liveMetrics) return savedMetrics || { channels: [], masterPeak: null, masterClips: 0, recentPlay: 0 };
  const round = v => (v == null ? null : Math.round(v * 10) / 10);
  return {
    channels: peakHist.map((hist, i) => ({
      peak: hasAudio[i] ? round(histMax(hist)) : null,
      gr: hasAudio[i] && state.channels[i].compOn ? round(histMax(grHist[i])) : null,
    })),
    masterPeak: round(histMax(masterHist)),
    masterClips: clipTimes.filter(t => t > playClock - CLIP_WINDOW).length,
    recentPlay: Math.round(playClock),
  };
}

function clearChannelMeasure(i) {
  if (!liveMetrics) {
    // oude meting geldt niet meer na een wijziging
    if (savedMetrics?.channels?.[i]) { savedMetrics.channels[i].peak = null; savedMetrics.channels[i].gr = null; }
    return;
  }
  peakHist[i].length = 0;
  grHist[i].length = 0;
}

// ---------------- laden ----------------
async function init() {
  try {
    data = mixId ? await api(`/admin/mixes/${mixId}`) : await api(`/assignments/${assignmentId}`);
  } catch (e) {
    if (e.status === 401) { location.href = '/'; return; }
    $('ovTitle').textContent = 'Kan de opdracht niet openen';
    $('ovText').textContent = e.message;
    return;
  }
  const a = data.assignment;
  mode = data.viewer === 'student' ? 'student' : mixId ? 'review' : 'preview';

  names = a.multitrack.demo
    ? songChannels(a.multitrack.song).slice()
    : Array.from({ length: NUM_CHANNELS }, (_, i) => a.multitrack.stems.find(s => s.channel === i + 1)?.name || '');
  hasAudio = a.multitrack.demo
    ? names.map(n => !!n)
    : Array.from({ length: NUM_CHANNELS }, (_, i) => !!a.multitrack.stems.find(s => s.channel === i + 1));
  startState = a.start_state ? normalizeState(a.start_state, names, a.start_fader) : defaultState(names, a.start_fader);
  state = data.mix?.state ? normalizeState(data.mix.state, names, a.start_fader) : structuredClone(startState);
  savedMetrics = data.mix?.metrics || null;
  locked = mode === 'student' && data.mix?.status === 'ingeleverd';

  document.title = `${a.title} · Mengtafel`;
  $('title').textContent = a.title;
  $('subtitle').textContent = `${a.multitrack.name}${a.multitrack.artist ? ' – ' + a.multitrack.artist : ''}` +
    (data.student ? ` · ${data.student.name} (${data.student.className})` : '');
  $('back').href = mode === 'student' ? '/leerling.html' : '/docent.html';

  const banner = $('banner');
  if (mode === 'review') {
    banner.textContent = `Je bekijkt de mix van ${data.student.name}. Je kunt luisteren en draaien, maar wijzigingen worden niet opgeslagen.`;
    banner.classList.remove('hidden');
  } else if (mode === 'preview') {
    banner.textContent = 'Voorbeeldweergave voor de docent. Stel eventueel een startmix in en klik op "Opslaan als startmix".';
    banner.classList.remove('hidden');
    $('btnStart').classList.remove('hidden');
  } else if (locked) {
    banner.textContent = 'Je hebt deze opdracht ingeleverd. Je kunt nog luisteren, maar niets meer veranderen.';
    banner.classList.remove('hidden');
  }
  if (mode === 'student' && !locked) $('btnSubmit').classList.remove('hidden');
  if (locked) $('btnReset').disabled = true;

  try {
    engine = await MixerEngine.create(NUM_CHANNELS);
  } catch (e) {
    $('ovTitle').textContent = 'Je browser wordt niet ondersteund';
    $('ovText').textContent = 'Gebruik een recente versie van Chrome, Edge, Firefox of Safari.';
    return;
  }
  buildStrips();
  buildMaster();
  buildDetail();
  buildBanks();
  engine.apply(state);
  selectChannel(Math.max(0, hasAudio.indexOf(true)));
  renderTask();
  bindTransport();

  try {
    await loadAudio(a.multitrack);
  } catch (e) {
    $('ovTitle').textContent = 'Laden mislukt';
    $('ovText').textContent = e.message;
    return;
  }
  applyEmptyVisibility();
  $('ovTitle').textContent = 'Klaar!';
  $('ovText').textContent = 'Tip: zet een koptelefoon op. Spatiebalk = afspelen/pauze, ← → = ander kanaal kiezen, M = mute, S = solo.';
  $('ovStart').classList.remove('hidden');
  $('ovStart').onclick = () => {
    engine.ctx.resume();
    $('overlay').classList.add('hidden');
  };
  requestAnimationFrame(frame);
  if (mode === 'student' && !locked) startAutosave();
}

async function loadAudio(mt) {
  const bar = $('ovBar');
  if (mt.demo) {
    $('ovText').textContent = `${mt.name} wordt gemaakt…`;
    const { render } = await import(`./songs/${mt.song}.js`);
    const bufs = await render((d, t) => (bar.style.width = (d / t) * 100 + '%'));
    engine.setBuffers(Array.from({ length: NUM_CHANNELS }, (_, i) => bufs[i] || null));
    return;
  }
  const stems = mt.stems;
  if (!stems.length) throw new Error('Deze multitrack heeft nog geen audiosporen.');
  const total = stems.reduce((s, x) => s + (x.size || 0), 0) || 1;
  let loaded = 0, decoded = 0;
  const buffers = new Array(NUM_CHANNELS).fill(null);
  const update = () => {
    bar.style.width = Math.min(100, (loaded / total) * 100) + '%';
    $('ovText').textContent = `Sporen laden: ${decoded} van ${stems.length} klaar (${(loaded / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB)`;
  };
  const queue = stems.slice();
  const worker = async () => {
    while (queue.length) {
      const s = queue.shift();
      const res = await fetch(`/api/stems/${s.id}`);
      if (!res.ok) throw new Error(`Spoor "${s.name}" kon niet geladen worden`);
      const reader = res.body.getReader();
      const parts = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        loaded += value.length;
        update();
      }
      const blob = await new Blob(parts).arrayBuffer();
      try {
        buffers[s.channel - 1] = await engine.ctx.decodeAudioData(blob);
      } catch {
        toast(`Kanaal ${s.channel} (${s.name}): audioformaat niet ondersteund`, 'bad');
        hasAudio[s.channel - 1] = false;
        strips[s.channel - 1]?.el.classList.add('empty');
      }
      decoded++;
      update();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  engine.setBuffers(buffers);
}

// ---------------- wijzigen ----------------
let dirty = false;
let lastInteraction = Date.now();

function change(i, key, value) {
  if (locked) return;
  const ch = state.channels[i];
  if (ch[key] === value) return;
  ch[key] = value;
  if (['gain', 'phase', 'hpfOn', 'hpfFreq', 'gateOn', 'gateThr', 'gateRange', 'gateRelease', 'eqOn', 'lowGain', 'lowFreq', 'midGain', 'midFreq', 'midQ', 'highGain', 'highFreq', 'compOn', 'compThr', 'compRatio', 'compMakeup'].includes(key)) {
    clearChannelMeasure(i);
  }
  if (key === 'solo' || key === 'mute') engine.apply(state);
  else engine.setChannel(i, ch, state.channels.some(c => c.solo));
  syncStrip(i);
  if (i === sel) syncDetail();
  touched();
}

function changeGlobal(fn) {
  if (locked) return;
  fn();
  engine.applyGlobal(state);
  touched();
}

function touched() {
  dirty = true;
  lastInteraction = Date.now();
  scheduleTaskRender();
}

// ---------------- kanaalstrips ----------------
function chColor(name) {
  const n = (name || '').toLowerCase();
  if (/kick|bd|snare|sn\b|tom|hat|hh|oh\b|overhead|ride|cymb|crash|room|drum|perc|shaker|conga|clap|tamb/.test(n)) return '#ef5b5b';
  if (/bas|bass/.test(n)) return '#5b9bff';
  if (/gtr|gitaar|guitar|git\b/.test(n)) return '#f5a623';
  if (/key|piano|toets|organ|orgel|synth|pad|rhodes|lead|strings|str\b/.test(n)) return '#b07cff';
  if (/vox|vocal|zang|voc|bv|koor|choir|stem/.test(n)) return '#3ddc84';
  if (/fx|sfx|effect/.test(n)) return '#22c5c5';
  return '#8a93a6';
}

function buildStrips() {
  const wrap = $('strips');
  for (let i = 0; i < NUM_CHANNELS; i++) {
    const s = {};
    const ch = state.channels[i];
    s.nameEl = h('div', { class: 'strip-name', title: 'Klik = selecteren, dubbelklik = naam wijzigen' },
      h('span', { class: 'num' }, i + 1), s.nm = h('span', { class: 'nm' }, ch.name || '—'));
    s.nameEl.onclick = () => selectChannel(i);
    s.nameEl.ondblclick = () => {
      if (locked) return;
      const n = prompt(`Naam voor kanaal ${i + 1}`, state.channels[i].name);
      if (n != null) change(i, 'name', n.slice(0, 20));
    };
    s.gain = new Knob({ label: 'Gain', min: -20, max: 20, value: ch.gain, def: 0, step: 0.5, bipolar: true, format: v => fmtDb(v), readonly: isLocked, onChange: v => change(i, 'gain', v) });
    const led = (txt, title) => { const l = h('span', { class: 'led', title }, txt); l.onclick = () => selectChannel(i); return l; };
    s.leds = { hpf: led('LC', 'Low cut'), gate: led('GT', 'Gate'), eq: led('EQ', 'Equalizer'), comp: led('CMP', 'Compressor') };
    s.rev = new Knob({ label: 'Galm', size: 28, value: ch.sendRev, def: MIN_DB, ...sendScale, color: '#b07cff', readonly: isLocked, onChange: v => change(i, 'sendRev', v) });
    s.dly = new Knob({ label: 'Delay', size: 28, value: ch.sendDly, def: MIN_DB, ...sendScale, color: '#22c5c5', readonly: isLocked, onChange: v => change(i, 'sendDly', v) });
    s.pan = new Knob({ label: 'Pan', min: -1, max: 1, value: ch.pan, def: 0, step: 0.01, bipolar: true, color: '#ffd23f', readonly: isLocked, format: fmtPan, onChange: v => change(i, 'pan', v) });
    s.mute = h('button', { class: 'mute', title: 'Mute (kanaal uit)' }, 'M');
    s.solo = h('button', { class: 'solo', title: 'Solo (alleen dit kanaal horen)' }, 'S');
    s.mute.onclick = () => change(i, 'mute', !state.channels[i].mute);
    s.solo.onclick = () => change(i, 'solo', !state.channels[i].solo);
    s.fader = new Fader({ value: ch.fader, readonly: isLocked, onChange: v => change(i, 'fader', v) });
    s.meter = new Meter(7);
    s.db = h('div', { class: 'fader-db' });
    s.el = h('div', { class: 'strip' + (hasAudio[i] ? '' : ' empty') },
      s.nameEl,
      s.gain.el,
      h('div', { class: 'leds' }, s.leds.hpf, s.leds.gate, s.leds.eq, s.leds.comp),
      h('div', { class: 'sends' }, s.rev.el, s.dly.el),
      s.pan.el,
      h('div', { class: 'ms' }, s.mute, s.solo),
      h('div', { class: 'fader-area' }, s.fader.el, s.meter.el),
      s.db,
    );
    wrap.append(s.el);
    strips.push(s);
    syncStrip(i);
  }
}

const fmtPan = v => (Math.abs(v) < 0.005 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100));

function syncStrip(i) {
  const s = strips[i], ch = state.channels[i];
  s.nm.textContent = ch.name || '—';
  s.nameEl.style.setProperty('--chcolor', chColor(ch.name));
  s.gain.set(ch.gain);
  s.rev.set(ch.sendRev);
  s.dly.set(ch.sendDly);
  s.pan.set(ch.pan);
  s.fader.set(ch.fader);
  s.db.textContent = fmtDb(ch.fader);
  s.mute.classList.toggle('on', ch.mute);
  s.solo.classList.toggle('on', ch.solo);
  s.leds.hpf.classList.toggle('on', ch.hpfOn);
  s.leds.gate.classList.toggle('on', ch.gateOn);
  s.leds.eq.classList.toggle('on', ch.eqOn && (ch.lowGain || ch.midGain || ch.highGain));
  s.leds.comp.classList.toggle('on', ch.compOn);
}

// Lege kanalen (geen audio) worden standaard verborgen, zodat een nummer met 12 sporen niet 32 stroken toont.
let showEmpty = false;
const bankBtns = [];

function applyEmptyVisibility() {
  const any = hasAudio.some(Boolean);
  strips.forEach((s, i) => s.el.classList.toggle('hidden', any && !showEmpty && !hasAudio[i]));
  bankBtns.forEach((btn, b) => {
    const visible = strips.slice(b * 8, b * 8 + 8).some(s => !s.el.classList.contains('hidden'));
    btn.classList.toggle('hidden', !visible);
  });
  $('btnEmpty').classList.toggle('on', showEmpty);
  $('btnEmpty').classList.toggle('hidden', !any || strips.every((_, i) => hasAudio[i]));
  if (strips[sel]?.el.classList.contains('hidden')) selectChannel(Math.max(0, hasAudio.indexOf(true)));
}

function buildBanks() {
  const wrap = $('banks');
  for (let b = 0; b < 4; b++) {
    const btn = h('button', { class: 'm-btn' }, `${b * 8 + 1}–${b * 8 + 8}`);
    btn.onclick = () => {
      const first = strips.slice(b * 8, b * 8 + 8).find(s => !s.el.classList.contains('hidden'));
      if (first) $('strips').scrollLeft = first.el.offsetLeft - $('strips').offsetLeft;
    };
    bankBtns.push(btn);
    wrap.append(btn);
  }
  $('btnEmpty').onclick = () => { showEmpty = !showEmpty; applyEmptyVisibility(); };
  applyEmptyVisibility();
}

// ---------------- master ----------------
function buildMaster() {
  const m = master;
  m.revRet = new Knob({ label: 'Galm', value: state.fx.revReturn, def: 0, ...sendScale, color: '#b07cff', readonly: isLocked, onChange: v => changeGlobal(() => (state.fx.revReturn = v)) });
  m.dlyRet = new Knob({ label: 'Delay', value: state.fx.dlyReturn, def: 0, ...sendScale, color: '#22c5c5', readonly: isLocked, onChange: v => changeGlobal(() => (state.fx.dlyReturn = v)) });
  m.dlyTime = new Knob({ label: 'Tijd', min: 0.05, max: 1.2, log: true, value: state.fx.dlyTime, def: 0.45, color: '#22c5c5', readonly: isLocked, format: v => Math.round(v * 1000) + ' ms', onChange: v => changeGlobal(() => (state.fx.dlyTime = v)) });
  m.dlyFb = new Knob({ label: 'Feedback', min: 0, max: 0.85, value: state.fx.dlyFeedback, def: 0.3, color: '#22c5c5', readonly: isLocked, format: v => Math.round(v * 100) + '%', onChange: v => changeGlobal(() => (state.fx.dlyFeedback = v)) });
  m.fader = new Fader({ value: state.master.fader, master: true, readonly: isLocked, onChange: v => { changeGlobal(() => (state.master.fader = v)); m.db.textContent = fmtDb(v); } });
  m.meter = new Meter(9, 2);
  m.db = h('div', { class: 'fader-db' }, fmtDb(state.master.fader));
  m.clip = h('div', { class: 'clipinfo' });
  m.lufs = h('div', { class: 'lufs', title: 'Luidheid van de mix (short-term, laatste 3 seconden). Streamingdiensten mikken op ongeveer -14 LUFS.' },
    h('span', { class: 'lbl' }, 'Luidheid'), m.lufsVal = h('strong', {}, '—'), h('span', { class: 'unit' }, 'LUFS'));
  m.mono = h('button', { class: 'm-btn small toggle', title: 'Luister in mono (L+R samen). Zo hoor je faseproblemen en of alles ook op één speaker goed klinkt.' }, 'Mono');
  m.mono.onclick = () => {
    engine.setMono(!engine.mono);
    m.mono.classList.toggle('on', engine.mono);
  };
  $('masterSection').append(
    h('h4', {}, 'FX RETURNS'),
    h('div', { class: 'fx-grid' }, m.revRet.el, m.dlyRet.el, m.dlyTime.el, m.dlyFb.el),
    h('h4', {}, 'MASTER (L/R)'),
    h('div', { class: 'fader-area' }, m.fader.el, m.meter.el),
    h('div', { style: { textAlign: 'center' } }, m.db),
    m.clip,
    m.lufs,
    h('div', { style: { textAlign: 'center' } }, m.mono),
  );
}

function syncMaster() {
  master.revRet.set(state.fx.revReturn);
  master.dlyRet.set(state.fx.dlyReturn);
  master.dlyTime.set(state.fx.dlyTime);
  master.dlyFb.set(state.fx.dlyFeedback);
  master.fader.set(state.master.fader);
  master.db.textContent = fmtDb(state.master.fader);
}

// ---------------- geselecteerd kanaal ----------------
function buildDetail() {
  const d = detail;
  const k = (key, o) => (d[key] = new Knob({ size: 38, readonly: isLocked, ...o, onChange: v => change(sel, key, v) })).el;
  const onoff = (key, label, green) => {
    const b = h('button', { class: 'onoff' + (green ? ' green' : '') }, label);
    b.onclick = () => change(sel, key, !state.channels[sel][key]);
    d[key] = b;
    return b;
  };
  const hz = v => (v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + 'k' : Math.round(v)) + ' Hz';
  const db = v => fmtDb(v) + ' dB';

  d.num = h('div', { class: 'chnum' });
  d.name = h('div', { class: 'big' });
  d.prev = h('button', { class: 'm-btn small' }, '◀');
  d.next = h('button', { class: 'm-btn small' }, '▶');
  d.prev.onclick = () => selectChannel((sel + NUM_CHANNELS - 1) % NUM_CHANNELS);
  d.next.onclick = () => selectChannel((sel + 1) % NUM_CHANNELS);

  d.canvas = h('canvas');
  d.grBar = h('i');
  d.grText = h('span', {}, '0 dB');

  $('detail').append(
    h('div', { class: 'd-block d-name' },
      h('h4', {}, 'GESELECTEERD KANAAL'),
      h('div', { class: 'row', style: { display: 'flex', gap: '8px', alignItems: 'baseline' } }, d.num, d.name),
      h('div', { style: { display: 'flex', gap: '4px' } }, d.prev, d.next),
      h('div', { class: 'd-help' }, 'Klik op de naam van een kanaal om het hier te bewerken.'),
    ),
    h('div', { class: 'd-block' },
      h('h4', {}, 'INGANG'),
      h('div', { class: 'd-row' }, k('gain', { label: 'Gain', min: -20, max: 20, def: 0, step: 0.5, bipolar: true, format: db, value: 0 })),
      onoff('phase', 'Ø FASE'),
    ),
    h('div', { class: 'd-block' },
      h('h4', {}, 'LOW CUT'),
      h('div', { class: 'd-row' }, k('hpfFreq', { label: 'Freq', min: 20, max: 500, log: true, def: 80, format: hz, value: 80, color: '#ff8a4c' })),
      onoff('hpfOn', 'AAN'),
    ),
    h('div', { class: 'd-block' },
      h('h4', {}, 'GATE', onoff('gateOn', 'AAN')),
      h('div', { class: 'd-row' },
        k('gateThr', { label: 'Threshold', min: -80, max: 0, def: -40, step: 0.5, format: db, value: -40, color: '#22c5c5' }),
        k('gateRange', { label: 'Range', min: -80, max: 0, def: -60, step: 1, format: db, value: -60, color: '#22c5c5' }),
        k('gateRelease', { label: 'Release', min: 0.02, max: 2, log: true, def: 0.15, format: v => Math.round(v * 1000) + ' ms', value: 0.15, color: '#22c5c5' }),
      ),
      h('h4', {}, 'STATUS', d.gateState = h('span', { class: 'gate-state' }, '—')),
    ),
    h('div', { class: 'd-block' },
      h('h4', {}, 'EQUALIZER', onoff('eqOn', 'AAN', true)),
      h('div', { class: 'd-row' },
        k('lowGain', { label: 'Laag', min: -15, max: 15, def: 0, step: 0.5, bipolar: true, format: db, value: 0, color: '#ff8a4c' }),
        k('midGain', { label: 'Mid', min: -15, max: 15, def: 0, step: 0.5, bipolar: true, format: db, value: 0, color: '#3ddc84' }),
        k('highGain', { label: 'Hoog', min: -15, max: 15, def: 0, step: 0.5, bipolar: true, format: db, value: 0, color: '#4fb3ff' }),
      ),
      h('div', { class: 'd-row' },
        k('lowFreq', { label: 'Freq L', min: 40, max: 500, log: true, def: 120, format: hz, value: 120, color: '#ff8a4c' }),
        k('midFreq', { label: 'Freq M', min: 150, max: 8000, log: true, def: 1000, format: hz, value: 1000, color: '#3ddc84' }),
        k('highFreq', { label: 'Freq H', min: 2000, max: 16000, log: true, def: 8000, format: hz, value: 8000, color: '#4fb3ff' }),
        k('midQ', { label: 'Q mid', min: 0.3, max: 8, log: true, def: 1, format: v => v.toFixed(1), value: 1, color: '#3ddc84' }),
      ),
    ),
    h('div', { class: 'd-block d-eqgraph' }, d.canvas),
    h('div', { class: 'd-block' },
      h('h4', {}, 'COMPRESSOR', onoff('compOn', 'AAN')),
      h('div', { class: 'd-row' },
        k('compThr', { label: 'Threshold', min: -50, max: 0, def: -20, step: 0.5, format: db, value: -20, color: '#ff9f1a' }),
        k('compRatio', { label: 'Ratio', min: 1, max: 20, log: true, def: 4, format: v => v.toFixed(1) + ':1', value: 4, color: '#ff9f1a' }),
        k('compMakeup', { label: 'Make-up', min: 0, max: 20, def: 0, step: 0.5, format: db, value: 0, color: '#ff9f1a' }),
      ),
      h('h4', {}, 'GAIN REDUCTION', d.grText),
      h('div', { class: 'gr-meter' }, d.grBar),
    ),
  );
}

function selectChannel(i) {
  sel = i;
  strips.forEach((s, k) => s.el.classList.toggle('sel', k === i));
  syncDetail();
}

function syncDetail() {
  const ch = state.channels[sel];
  const d = detail;
  d.num.textContent = sel + 1;
  d.name.textContent = ch.name || `Kanaal ${sel + 1}`;
  for (const key of ['gain', 'hpfFreq', 'gateThr', 'gateRange', 'gateRelease', 'lowGain', 'midGain', 'highGain', 'lowFreq', 'midFreq', 'highFreq', 'midQ', 'compThr', 'compRatio', 'compMakeup']) d[key].set(ch[key]);
  for (const key of ['phase', 'hpfOn', 'gateOn', 'eqOn', 'compOn']) d[key].classList.toggle('on', !!ch[key]);
  d.hpfFreq.setDisabled(!ch.hpfOn);
  for (const key of ['gateThr', 'gateRange', 'gateRelease']) d[key].setDisabled(!ch.gateOn);
  for (const key of ['lowGain', 'midGain', 'highGain', 'lowFreq', 'midFreq', 'highFreq', 'midQ']) d[key].setDisabled(!ch.eqOn);
  for (const key of ['compThr', 'compRatio', 'compMakeup']) d[key].setDisabled(!ch.compOn);
}

// EQ-curve + spectrum
const FREQS = new Float32Array(240).map((_, k) => 20 * Math.pow(1000, k / 239));
let specData;
function drawEq() {
  const cv = detail.canvas;
  const w = cv.clientWidth, hgt = cv.clientHeight;
  if (!w || !hgt) return;
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, hgt);
  const fx = f => (Math.log(f / 20) / Math.log(1000)) * w;
  const dy = db => hgt / 2 - (db / 18) * (hgt / 2 - 8);
  g.font = '9px ui-monospace, Menlo, monospace';
  g.fillStyle = '#5c6474';
  g.strokeStyle = '#2a2f39';
  g.lineWidth = 1;
  for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
    const x = Math.round(fx(f)) + 0.5;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, hgt); g.stroke();
    g.fillText(f >= 1000 ? f / 1000 + 'k' : f, x + 2, hgt - 3);
  }
  for (const db of [-12, -6, 0, 6, 12]) {
    const y = Math.round(dy(db)) + 0.5;
    g.strokeStyle = db === 0 ? '#3e4553' : '#2a2f39';
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    g.fillText((db > 0 ? '+' : '') + db, 2, y - 2);
  }
  // spectrum van het kanaal (na EQ/compressor)
  const an = engine.channels[sel].analyser;
  if (engine.playing && hasAudio[sel]) {
    if (!specData || specData.length !== an.frequencyBinCount) specData = new Float32Array(an.frequencyBinCount);
    an.getFloatFrequencyData(specData);
    const nyq = engine.ctx.sampleRate / 2;
    g.beginPath();
    g.moveTo(0, hgt);
    for (let x = 0; x <= w; x += 2) {
      const f = 20 * Math.pow(1000, x / w);
      const bin = Math.min(specData.length - 1, Math.round((f / nyq) * specData.length));
      const v = Math.max(0, Math.min(1, (specData[bin] + 100) / 80));
      g.lineTo(x, hgt - v * hgt);
    }
    g.lineTo(w, hgt);
    g.closePath();
    g.fillStyle = 'rgba(79,179,255,0.18)';
    g.fill();
  }
  // EQ-curve
  const resp = engine.eqResponse(sel, FREQS);
  g.beginPath();
  for (let k = 0; k < FREQS.length; k++) {
    const x = fx(FREQS[k]), y = dy(Math.max(-18, Math.min(18, resp[k])));
    k ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.strokeStyle = state.channels[sel].eqOn || state.channels[sel].hpfOn ? '#ffd23f' : '#6b7384';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#8d95a5';
  g.fillText('EQ-curve (geel) en spectrum (blauw)', w - 190, 12);
}

// ---------------- transport ----------------
const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function bindTransport() {
  const play = $('btnPlay');
  const toggle = () => {
    if (!engine.duration) return;
    engine.playing ? engine.pause() : engine.play();
    play.textContent = engine.playing ? '❚❚' : '▶';
    play.classList.toggle('on', engine.playing);
    if (engine.playing && !liveMetrics) liveMetrics = true;
  };
  play.onclick = toggle;
  $('btnStop').onclick = () => { engine.pause(); engine.seek(0); play.textContent = '▶'; play.classList.remove('on'); };
  $('btnLoop').onclick = e => { engine.loop = !engine.loop; e.currentTarget.classList.toggle('on', engine.loop); };
  $('timeline').oninput = e => engine.seek((e.target.value / 1000) * engine.duration);
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (!$('overlay').classList.contains('hidden')) return; // eerst "Start de mengtafel"
    const slider = e.target.getAttribute?.('role') === 'slider';
    if (e.code === 'Space') { e.preventDefault(); toggle(); return; }
    if (slider) return; // pijltjes horen bij de knop of fader die focus heeft
    const visible = strips.map((s, i) => i).filter(i => !strips[i].el.classList.contains('hidden'));
    const pos = visible.indexOf(sel);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = visible[(pos + (e.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length];
      selectChannel(next);
      strips[next].el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (e.key === 'm' || e.key === 'M') change(sel, 'mute', !state.channels[sel].mute);
    else if (e.key === 's' || e.key === 'S') change(sel, 'solo', !state.channels[sel].solo);
    else if (e.key === 'Home') { e.preventDefault(); $('btnStop').click(); }
  });
  $('btnClearSolo').onclick = () => state.channels.forEach((c, i) => c.solo && change(i, 'solo', false));
  $('btnClearMute').onclick = () => state.channels.forEach((c, i) => c.mute && change(i, 'mute', false));
  $('btnTask').onclick = () => $('taskPanel').classList.toggle('hidden');
  $('btnTaskClose').onclick = () => $('taskPanel').classList.add('hidden');
  $('btnReset').onclick = () => {
    if (locked || !confirm('Weet je zeker dat je de hele mix terug wilt zetten naar de beginstand?')) return;
    state = structuredClone(startState);
    engine.apply(state);
    state.channels.forEach((_, i) => { syncStrip(i); clearChannelMeasure(i); });
    syncMaster();
    syncDetail();
    touched();
  };
  $('btnSubmit').onclick = submit;
  $('btnStart').onclick = async () => {
    if (!confirm('De huidige stand van de mengtafel wordt de startmix voor alle leerlingen die nog niet begonnen zijn. Doorgaan?')) return;
    const s = structuredClone(state);
    s.channels.forEach(c => (c.solo = false));
    try {
      await api(`/admin/assignments/${data.assignment.id}/start-state`, { method: 'PUT', body: { state: s } });
      startState = normalizeState(s, names);
      toast('Startmix opgeslagen');
    } catch (e) { toast(e.message, 'bad'); }
  };
}

// ---------------- animatie ----------------
let lastT = performance.now();
let lastTimeline = 0;
let lastLufs = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  engine.tick();
  const lv = engine.readLevels();
  if (engine.playing) {
    playClock += dt;
    lv.channels.forEach((db, i) => {
      if (!hasAudio[i]) return;
      pushHist(peakHist[i], db);
      if (state.channels[i].compOn) pushHist(grHist[i], -lv.gr[i]);
    });
    const mp = Math.max(lv.master[0], lv.master[1]);
    pushHist(masterHist, mp);
    if (mp >= -0.05 && (!clipTimes.length || playClock - clipTimes[clipTimes.length - 1] > 0.3)) clipTimes.push(playClock);
  }
  for (let i = 0; i < NUM_CHANNELS; i++) {
    strips[i].meter.update([lv.channels[i]], now);
    strips[i].leds.comp.classList.toggle('gr', lv.gr[i] < -1);
    strips[i].leds.gate.classList.toggle('gr', lv.gate[i] < -3);
  }
  master.meter.update(lv.master, now);
  const recentClips = clipTimes.filter(t => t > playClock - CLIP_WINDOW).length;
  master.clip.textContent = recentClips ? `⚠ ${recentClips}× geclipt (laatste 20 s)` : 'Geen clipping';
  master.clip.classList.toggle('bad', recentClips > 0);
  const loud = engine.readLoudness(now);
  if (now - lastLufs > 200) {
    lastLufs = now;
    const st = loud.shortTerm;
    master.lufsVal.textContent = st == null || st < -70 ? '—' : st.toFixed(1);
    master.lufs.classList.toggle('hot', st != null && st > -9);
  }

  const gr = lv.gr[sel];
  detail.grBar.style.width = Math.min(100, (-gr / 20) * 100) + '%';
  detail.grText.textContent = gr.toFixed(1) + ' dB';
  const gs = detail.gateState;
  if (!state.channels[sel].gateOn) { gs.textContent = 'uit'; gs.className = 'gate-state'; }
  else if (lv.gate[sel] < -3) { gs.textContent = 'DICHT'; gs.className = 'gate-state closed'; }
  else { gs.textContent = 'OPEN'; gs.className = 'gate-state open'; }
  drawEq();

  const pos = engine.position;
  $('time').textContent = `${fmtTime(pos)} / ${fmtTime(engine.duration || 0)}`;
  if (now - lastTimeline > 250 && document.activeElement !== $('timeline')) {
    $('timeline').value = engine.duration ? Math.round((pos / engine.duration) * 1000) : 0;
    lastTimeline = now;
  }
  if (!engine.playing && $('btnPlay').classList.contains('on')) { $('btnPlay').textContent = '▶'; $('btnPlay').classList.remove('on'); }
  if (engine.playing && now - lastTaskRender > 1000) renderTask();
  requestAnimationFrame(frame);
}

// ---------------- opdracht en controles ----------------
let lastTaskRender = 0, taskTimer;
function scheduleTaskRender() {
  clearTimeout(taskTimer);
  taskTimer = setTimeout(renderTask, 250);
}

function renderTask() {
  lastTaskRender = performance.now();
  const a = data.assignment;
  const body = $('taskBody');
  const checks = a.checks || [];
  const { results, score, max } = evaluateChecks(checks, state, currentMetrics());
  $('scoreBadge').textContent = max ? `${score}/${max}` : '';
  body.replaceChildren(...[
    h('h2', { style: { margin: '0 0 8px', fontSize: '18px' } }, a.title),
    h('div', { class: 'desc' }, a.description || ''),
    data.mix?.feedback ? h('div', {}, h('h3', {}, 'Feedback van de docent'), h('div', { class: 'fb' }, data.mix.feedback)) : null,
    data.mix?.grade ? h('p', {}, h('strong', {}, 'Beoordeling: '), data.mix.grade) : null,
    max ? h('h3', {}, `Controlelijst (${score} van ${max} goed)`) : null,
    max ? h('ul', { class: 'checks' }, checks.map((c, k) =>
      h('li', { class: results[k].pass ? 'pass' : 'fail' },
        h('span', { class: 'ic' }, results[k].pass ? '✓' : '✗'),
        h('span', {}, describeCheck(c, names), h('span', { class: 'info' }, results[k].info))))) : null,
    max ? h('p', { class: 'info', style: { color: 'var(--c-muted)', fontSize: '12px' } },
      'Piekniveaus en clipping worden gemeten terwijl de muziek speelt. Speel het nummer dus af na elke aanpassing.') : null,
    mode !== 'student' ? h('p', { style: { color: 'var(--c-muted)', fontSize: '12px' } },
      mode === 'review' && data.mix ? `Status: ${data.mix.status} · opgeslagen score: ${data.mix.score}/${data.mix.max_score}` : '') : null,
  ].filter(Boolean));
}

// ---------------- opslaan ----------------
let activeSec = 0, saving = false, lastSavedPlay = 0;

function startAutosave() {
  setInterval(() => {
    if (!document.hidden && (engine.playing || Date.now() - lastInteraction < 60000)) activeSec++;
  }, 1000);
  setInterval(() => {
    const metricsNew = liveMetrics && playClock - lastSavedPlay > 5;
    if (dirty || metricsNew || activeSec >= 60) save();
  }, 12000);
  window.addEventListener('beforeunload', () => {
    if (!dirty && !activeSec) return;
    fetch(`/api/mixes/${data.assignment.id}`, {
      method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload()),
    });
  });
  setSaveStatus(data.mix ? 'Opgeslagen' : 'Nog niet opgeslagen');
}

function payload() {
  const s = structuredClone(state);
  return { state: s, metrics: currentMetrics(), active: activeSec };
}

function setSaveStatus(t) { $('saveStatus').textContent = t; }

async function save() {
  if (saving || locked || mode !== 'student') return;
  saving = true;
  const body = payload();
  const sentActive = activeSec;
  const wasPlay = playClock;
  dirty = false;
  setSaveStatus('Opslaan…');
  try {
    await api(`/mixes/${data.assignment.id}`, { method: 'PUT', body });
    activeSec = Math.max(0, activeSec - sentActive);
    lastSavedPlay = wasPlay;
    data.mix = data.mix || {};
    setSaveStatus('Opgeslagen ' + new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    dirty = true;
    setSaveStatus('⚠ Niet opgeslagen');
    if (e.status === 409) { locked = true; toast(e.message, 'bad'); }
    else if (e.status === 401 || e.status === 403) toast(e.message + ' Log opnieuw in.', 'bad');
  } finally {
    saving = false;
  }
}

async function submit() {
  const { score, max } = evaluateChecks(data.assignment.checks, state, currentMetrics());
  const msg = max
    ? `Je hebt nu ${score} van de ${max} controles goed.\n\nNa het inleveren kun je niets meer aanpassen. Weet je het zeker?`
    : 'Na het inleveren kun je niets meer aanpassen. Weet je het zeker?';
  if (!confirm(msg)) return;
  dirty = true;
  await save();
  try {
    await api(`/mixes/${data.assignment.id}/submit`, { method: 'POST' });
    locked = true;
    $('btnSubmit').classList.add('hidden');
    $('btnReset').disabled = true;
    const banner = $('banner');
    banner.textContent = 'Ingeleverd! Je docent kan je mix nu beluisteren. Je kunt nog wel luisteren.';
    banner.classList.remove('hidden');
    setSaveStatus('Ingeleverd');
    toast('Je mix is ingeleverd 🎉');
  } catch (e) { toast(e.message, 'bad'); }
}

init();
