// Процедурный звук без файлов: двигатель (два осциллятора) и визг шин (фильтрованный шум).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GEARS = [0, 0.14, 0.27, 0.42, 0.6, 0.8, 1.01];   // границы передач в долях максималки

export class CarAudio {
  constructor() {
    this.ctx = null;
    const unlock = () => {                              // браузер разрешает звук только после касания
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this._build(new AC());
      if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
    };
    for (const t of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(t, unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      (document.hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
    });
  }

  _build(ctx) {
    this.ctx = ctx;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.master = gain(0, ctx.destination);

    this.engine = gain(0.1, this.master);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass'; this.filter.frequency.value = 500; this.filter.connect(this.engine);
    this.oscs = [['sawtooth', 1, 0.6], ['square', 0.5, 0.4], ['triangle', 2.01, 0.25]].map(([type, mul, vol]) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = 45 * mul;
      o.connect(gain(vol, this.filter)); o.start();
      return { o, mul };
    });

    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    this.band = ctx.createBiquadFilter();
    this.band.type = 'bandpass'; this.band.frequency.value = 1100; this.band.Q.value = 9;
    this.tyres = gain(0, this.master);
    noise.connect(this.band); this.band.connect(this.tyres); noise.start();
  }

  _set(param, v, tau = 0.05) { param.setTargetAtTime(v, this.ctx.currentTime, tau); }

  mute() { if (this.ctx) this._set(this.master.gain, 0); }

  update(car, inp) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const b = car.body, P = car.P, speed = Math.hypot(b.vx, b.vz);
    const s = clamp(Math.abs(b.vf) / P.maxSpeed, 0, 1);
    const g = Math.max(0, GEARS.findIndex((top) => s < top) - 1);
    let rpm = (s - GEARS[g]) / (GEARS[g + 1] - GEARS[g]);
    rpm = g === 0 ? rpm * 0.9 : 0.35 + rpm * 0.6;       // после переключения обороты падают не до нуля
    if (inp.gas && (b.drifting || speed < 2)) rpm = Math.max(rpm, b.drifting ? 0.8 : 0.35);

    const pitch = clamp(1.45 - P.mass / 4500, 0.6, 1.1); // тяжёлые машины звучат ниже
    const f = (42 + rpm * 115) * pitch;
    for (const { o, mul } of this.oscs) this._set(o.frequency, f * mul, 0.06);
    this._set(this.filter.frequency, 320 + rpm * 900 + (inp.gas ? 900 : 0), 0.08);
    this._set(this.engine.gain, (inp.gas ? 0.16 : 0.08) + rpm * 0.05);

    let skid = 0;
    if (b.drifting) skid = clamp(Math.abs(b.vl) / 12, 0.35, 1);
    else if (speed > 8 && (inp.hand || (inp.brake && b.vf > 8))) skid = 0.6;
    if (car.y < -0.05) skid = 0;                         // в воде шины не визжат
    this._set(this.tyres.gain, skid * 0.35, skid ? 0.04 : 0.1);
    this._set(this.band.frequency, 900 + speed * 8 + Math.random() * 120, 0.05);
    this._set(this.master.gain, 0.7);
  }
}