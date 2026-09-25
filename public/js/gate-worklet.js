// Noise gate als AudioWorklet: laat geluid door boven de threshold,
// en dempt het (met "range" dB) als het signaal eronder zakt.
class GateProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'threshold', defaultValue: -40, minValue: -100, maxValue: 0, automationRate: 'k-rate' },
      { name: 'range', defaultValue: -60, minValue: -100, maxValue: 0, automationRate: 'k-rate' },
      { name: 'attack', defaultValue: 0.001, minValue: 0.0001, maxValue: 0.5, automationRate: 'k-rate' },
      { name: 'hold', defaultValue: 0.05, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
      { name: 'release', defaultValue: 0.15, minValue: 0.005, maxValue: 3, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.env = 0;
    this.gain = 1;
    this.open = false;
    this.holdLeft = 0;
    this.lastSent = 0;
    this.counter = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0) return true;
    const sr = sampleRate;
    const thr = Math.pow(10, parameters.threshold[0] / 20);
    const thrClose = thr * 0.708; // 3 dB hysterese: voorkomt "klapperen"
    const floor = Math.pow(10, parameters.range[0] / 20);
    const attC = 1 - Math.exp(-1 / (parameters.attack[0] * sr));
    const relC = 1 - Math.exp(-1 / (parameters.release[0] * sr));
    const envDecay = Math.exp(-1 / (0.01 * sr));
    const holdSamples = parameters.hold[0] * sr;
    const n = input[0].length;
    const chs = input.length;

    for (let i = 0; i < n; i++) {
      let lvl = 0;
      for (let c = 0; c < chs; c++) {
        const v = Math.abs(input[c][i]);
        if (v > lvl) lvl = v;
      }
      this.env = lvl > this.env ? lvl : this.env * envDecay;
      if (this.env >= thr) { this.open = true; this.holdLeft = holdSamples; }
      else if (this.env < thrClose) {
        if (this.holdLeft > 0) this.holdLeft--;
        else this.open = false;
      }
      const target = this.open ? 1 : floor;
      this.gain += (target - this.gain) * (target > this.gain ? attC : relC);
      for (let c = 0; c < chs; c++) output[c][i] = input[c][i] * this.gain;
    }

    // stuur af en toe de huidige demping (in dB) naar de interface
    if (++this.counter >= 8) {
      this.counter = 0;
      const db = this.gain <= 1e-5 ? -100 : 20 * Math.log10(this.gain);
      if (Math.abs(db - this.lastSent) > 0.5) { this.port.postMessage(db); this.lastSent = db; }
    }
    return true;
  }
}

registerProcessor('gate', GateProcessor);
