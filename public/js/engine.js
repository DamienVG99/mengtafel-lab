// Audio-engine van de mengtafel (Web Audio API).
import { dbToGain, gainToDb, MIN_DB } from './mixstate.js';

function makeImpulse(ctx, seconds = 2.2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      // ruis die exponentieel uitsterft (RT60 = seconds), licht gefilterd
      lp += 0.55 * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.exp((-6.9 * t) / seconds) * (t < 0.004 ? t / 0.004 : 1);
    }
  }
  return buf;
}

export class MixerEngine {
  // Maak de engine altijd via MixerEngine.create(): de gate-worklet moet eerst geladen zijn.
  static async create(numChannels = 32) {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'playback' });
    await ctx.audioWorklet.addModule('/js/gate-worklet.js');
    return new MixerEngine(ctx, numChannels);
  }

  constructor(ctx, numChannels = 32) {
    this.ctx = ctx;
    this.n = numChannels;
    this.buffers = new Array(numChannels).fill(null);
    this.sources = [];
    this.playing = false;
    this.offset = 0;
    this.startTime = 0;
    this.loop = true;
    this.tmp = new Float32Array(2048);

    // Master
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    // Mono-controle: de GainNode mixt stereo naar mono als (L+R)/2 en dat klinkt op beide speakers. Alleen om te luisteren, niet opgeslagen.
    this.monoBus = ctx.createGain();
    this.monoBus.channelCount = 1;
    this.monoBus.channelCountMode = 'explicit';
    this.monoBus.channelInterpretation = 'speakers';
    this.monoBus.connect(ctx.destination);
    this.mono = false;
    // Luidheid (LUFS): K-weighting volgens ITU-R BS.1770 (hoogdoorlaat 38 Hz + shelf +4 dB boven ~1,7 kHz)
    const kHp = ctx.createBiquadFilter();
    kHp.type = 'highpass';
    kHp.frequency.value = 38;
    kHp.Q.value = 0.5;
    const kShelf = ctx.createBiquadFilter();
    kShelf.type = 'highshelf';
    kShelf.frequency.value = 1681;
    kShelf.gain.value = 4;
    const kSplit = ctx.createChannelSplitter(2);
    this.master.connect(kHp).connect(kShelf).connect(kSplit);
    this.loudAn = [0, 1].map(i => {
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      kSplit.connect(an, i);
      return an;
    });
    this.loudTmp = new Float32Array(1024);
    this.loudHist = [];
    const split = ctx.createChannelSplitter(2);
    this.master.connect(split);
    this.masterAn = [0, 1].map(i => {
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      split.connect(an, i);
      return an;
    });

    // FX 1: galm
    this.revIn = ctx.createGain();
    const pre = ctx.createDelay(0.2);
    pre.delayTime.value = 0.025;
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = makeImpulse(ctx, 2.2);
    this.revRet = ctx.createGain();
    this.revIn.connect(pre).connect(this.reverb).connect(this.revRet).connect(this.master);

    // FX 2: delay (echo)
    this.dlyIn = ctx.createGain();
    this.delay = ctx.createDelay(2);
    this.dlyFb = ctx.createGain();
    const dlyLp = ctx.createBiquadFilter();
    dlyLp.type = 'lowpass';
    dlyLp.frequency.value = 3500;
    this.dlyRet = ctx.createGain();
    this.dlyIn.connect(this.delay).connect(dlyLp);
    dlyLp.connect(this.dlyFb).connect(this.delay);
    dlyLp.connect(this.dlyRet).connect(this.master);

    this.channels = Array.from({ length: numChannels }, () => this._buildChannel());
  }

  _buildChannel() {
    const ctx = this.ctx;
    const c = {
      input: ctx.createGain(),
      hpf: ctx.createBiquadFilter(),
      gate: new AudioWorkletNode(ctx, 'gate'),
      gateDb: 0,
      low: ctx.createBiquadFilter(),
      mid: ctx.createBiquadFilter(),
      high: ctx.createBiquadFilter(),
      comp: ctx.createDynamicsCompressor(),
      makeup: ctx.createGain(),
      post: ctx.createGain(),
      analyser: ctx.createAnalyser(),
      mute: ctx.createGain(),
      fader: ctx.createGain(),
      pan: ctx.createStereoPanner(),
      sendRev: ctx.createGain(),
      sendDly: ctx.createGain(),
      hpfActive: null,
      gateActive: null,
      compActive: null,
    };
    c.gate.port.onmessage = e => (c.gateDb = e.data);
    c.hpf.type = 'highpass';
    c.hpf.Q.value = 0.707;
    c.low.type = 'lowshelf';
    c.mid.type = 'peaking';
    c.high.type = 'highshelf';
    c.comp.knee.value = 6;
    c.comp.attack.value = 0.01;
    c.comp.release.value = 0.2;
    c.analyser.fftSize = 2048;
    c.analyser.smoothingTimeConstant = 0.7;
    c.analyser.channelCount = 1;
    c.analyser.channelCountMode = 'explicit';

    c.low.connect(c.mid).connect(c.high);
    c.post.connect(c.analyser);
    c.post.connect(c.mute).connect(c.fader).connect(c.pan).connect(this.master);
    c.fader.connect(c.sendRev).connect(this.revIn);
    c.fader.connect(c.sendDly).connect(this.dlyIn);
    this._route(c, false, false, false);
    return c;
  }

  // Schakelt low cut, gate en compressor echt uit de signaalweg (scheelt rekenkracht).
  // Signaalweg: ingang → [low cut] → [gate] → EQ → [compressor] → post
  _route(c, hpfOn, gateOn, compOn) {
    if (c.hpfActive === hpfOn && c.gateActive === gateOn && c.compActive === compOn) return;
    for (const n of [c.input, c.hpf, c.gate, c.high, c.comp, c.makeup]) n.disconnect();
    const pre = [c.input];
    if (hpfOn) pre.push(c.hpf);
    if (gateOn) pre.push(c.gate);
    pre.push(c.low);
    for (let k = 0; k < pre.length - 1; k++) pre[k].connect(pre[k + 1]);
    if (compOn) { c.high.connect(c.comp); c.comp.connect(c.makeup); c.makeup.connect(c.post); } else c.high.connect(c.post);
    c.hpfActive = hpfOn;
    c.gateActive = gateOn;
    c.compActive = compOn;
    if (!gateOn) c.gateDb = 0;
  }

  setChannel(i, ch, soloActive) {
    const c = this.channels[i];
    const t = this.ctx.currentTime;
    const set = (param, v) => param.setTargetAtTime(v, t, 0.012);
    this._route(c, !!ch.hpfOn, !!ch.gateOn, !!ch.compOn);
    const gp = name => c.gate.parameters.get(name);
    gp('threshold').setValueAtTime(ch.gateThr, t);
    gp('range').setValueAtTime(ch.gateRange, t);
    gp('release').setValueAtTime(ch.gateRelease, t);
    set(c.input.gain, dbToGain(ch.gain) * (ch.phase ? -1 : 1));
    set(c.hpf.frequency, ch.hpfFreq);
    set(c.low.frequency, ch.lowFreq);
    set(c.low.gain, ch.eqOn ? ch.lowGain : 0);
    set(c.mid.frequency, ch.midFreq);
    set(c.mid.Q, ch.midQ);
    set(c.mid.gain, ch.eqOn ? ch.midGain : 0);
    set(c.high.frequency, ch.highFreq);
    set(c.high.gain, ch.eqOn ? ch.highGain : 0);
    c.comp.threshold.value = ch.compThr;
    c.comp.ratio.value = ch.compRatio;
    set(c.makeup.gain, dbToGain(ch.compMakeup));
    const audible = !ch.mute && (!soloActive || ch.solo);
    set(c.mute.gain, audible ? 1 : 0);
    set(c.fader.gain, dbToGain(ch.fader));
    set(c.pan.pan, ch.pan);
    set(c.sendRev.gain, dbToGain(ch.sendRev));
    set(c.sendDly.gain, dbToGain(ch.sendDly));
  }

  apply(state) {
    const soloActive = state.channels.some(c => c.solo);
    state.channels.forEach((ch, i) => this.setChannel(i, ch, soloActive));
    this.applyGlobal(state);
  }

  applyGlobal(state) {
    const t = this.ctx.currentTime;
    this.revRet.gain.setTargetAtTime(dbToGain(state.fx.revReturn), t, 0.012);
    this.dlyRet.gain.setTargetAtTime(dbToGain(state.fx.dlyReturn), t, 0.012);
    this.delay.delayTime.setTargetAtTime(state.fx.dlyTime, t, 0.05);
    this.dlyFb.gain.setTargetAtTime(state.fx.dlyFeedback, t, 0.012);
    this.master.gain.setTargetAtTime(dbToGain(state.master.fader), t, 0.012);
  }

  setBuffers(buffers) {
    this.buffers = buffers;
    this.duration = Math.max(0, ...buffers.filter(Boolean).map(b => b.duration));
  }

  get position() {
    return this.playing ? Math.max(0, this.ctx.currentTime - this.startTime) : this.offset;
  }

  play() {
    if (this.playing || !this.duration) return;
    this.ctx.resume();
    const when = this.ctx.currentTime + 0.06;
    if (this.offset >= this.duration) this.offset = 0;
    this.sources = this.buffers.map((b, i) => {
      if (!b || this.offset >= b.duration) return null;
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      s.connect(this.channels[i].input);
      s.start(when, this.offset);
      return s;
    });
    this.startTime = when - this.offset;
    this.playing = true;
  }

  _stopSources() {
    for (const s of this.sources) {
      if (!s) continue;
      try { s.stop(); } catch {}
      s.disconnect();
    }
    this.sources = [];
  }

  pause() {
    if (!this.playing) return;
    this.offset = this.position;
    this._stopSources();
    this.playing = false;
    this.loudHist = [];
  }

  seek(t) {
    const was = this.playing;
    if (was) { this._stopSources(); this.playing = false; }
    this.offset = Math.max(0, Math.min(this.duration || 0, t));
    if (was) this.play();
  }

  // Moet elk frame aangeroepen worden: regelt het einde van het nummer.
  tick() {
    if (this.playing && this.position >= this.duration) {
      if (this.loop) this.seek(0);
      else { this.pause(); this.offset = 0; }
    }
  }

  _peak(an) {
    an.getFloatTimeDomainData(this.tmp);
    let p = 0;
    for (let i = 0; i < this.tmp.length; i++) {
      const v = Math.abs(this.tmp[i]);
      if (v > p) p = v;
    }
    return p;
  }

  // Mono-controle aan/uit: handig om faseproblemen en te brede panning te horen.
  setMono(on) {
    if (this.mono === on) return;
    // Alleen de uitgang omzetten; de meters en de LUFS-meting blijven aangesloten.
    this.master.disconnect(this.mono ? this.monoBus : this.ctx.destination);
    this.mono = on;
    this.master.connect(on ? this.monoBus : this.ctx.destination);
  }

  _meanSquare(an) {
    an.getFloatTimeDomainData(this.loudTmp);
    let s = 0;
    for (let i = 0; i < this.loudTmp.length; i++) s += this.loudTmp[i] * this.loudTmp[i];
    return s / this.loudTmp.length;
  }

  // Luidheid in LUFS over de laatste 3 s (short-term) en 0,4 s (momentary). Moet elk frame aangeroepen worden.
  readLoudness(now = performance.now()) {
    if (!this.playing) return { shortTerm: null, momentary: null };
    const ms = this._meanSquare(this.loudAn[0]) + this._meanSquare(this.loudAn[1]);
    this.loudHist.push({ t: now, ms });
    while (this.loudHist.length && this.loudHist[0].t < now - 3000) this.loudHist.shift();
    const lufs = arr => {
      if (!arr.length) return null;
      const mean = arr.reduce((a, x) => a + x.ms, 0) / arr.length;
      return mean > 1e-10 ? -0.691 + 10 * Math.log10(mean) : null;
    };
    return { shortTerm: lufs(this.loudHist), momentary: lufs(this.loudHist.filter(x => x.t >= now - 400)) };
  }

  resetLoudness() {
    this.loudHist = [];
  }

  // Piekniveaus in dBFS. Kanaalmeters meten vóór de fader (na gain/EQ/compressor).
  readLevels() {
    return {
      channels: this.channels.map((c, i) => (this.buffers[i] ? gainToDb(this._peak(c.analyser)) : MIN_DB)),
      gr: this.channels.map(c => (c.compActive ? c.comp.reduction : 0)),
      gate: this.channels.map(c => (c.gateActive ? c.gateDb : 0)),
      master: this.masterAn.map(an => gainToDb(this._peak(an))),
    };
  }

  // Frequentiekarakteristiek (in dB) van de filters van één kanaal.
  eqResponse(i, freqs) {
    const c = this.channels[i];
    const mag = new Float32Array(freqs.length);
    const phase = new Float32Array(freqs.length);
    const total = new Float32Array(freqs.length).fill(0);
    const nodes = [c.low, c.mid, c.high];
    if (c.hpfActive) nodes.push(c.hpf);
    for (const n of nodes) {
      n.getFrequencyResponse(freqs, mag, phase);
      for (let k = 0; k < freqs.length; k++) total[k] += 20 * Math.log10(Math.max(1e-6, mag[k]));
    }
    return total;
  }
}
