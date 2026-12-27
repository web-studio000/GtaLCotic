// Аркадная модель машины: велосипедная кинематика руля + боковое сцепление с дрифтом.
// Нос машины = +Z при heading 0, forward = (sin h, cos h). steerAngle > 0 — колёса влево.
// Параметры у каждой машины свои (config.cars[key].phys): разгон/максималка/сцепление/инертность.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class VehicleBody {
  constructor(P) {
    this.P = P;
    Object.assign(this, { x: 0, z: 0, heading: 0, vx: 0, vz: 0, vf: 0, vl: 0, af: 0, yawRate: 0, steerAngle: 0, drifting: false,
      slide: 0, slip: 0, slideTime: 0, counterTime: 0, kick: 0 });   // slide: +1 занос влево, -1 вправо, 0 нет
  }

  step(dt, inp) {
    const P = this.P;
    let fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    let lx = fz, lz = -fx;                                   // влево
    let vf = this.vx * fx + this.vz * fz;
    const vl = this.vx * lx + this.vz * lz;
    const sp = Math.abs(vf);
    if (P.drift) {
      this._tryDrift(dt, inp, vf);
      if (this.slide) { this._drift(dt, inp); return; }
    }

    // Руль: предел угла зависит от скорости так, что полный ввод = поворот на пределе сцепления (latAccel).
    // Поэтому быстрая машина на скорости поворачивает плавно, а тяжёлая/неуклюжая — раньше упирается в предел.
    let lim = Math.min(P.maxSteer, Math.atan((P.latAccel * P.wheelbase) / (sp * sp + 1.5)));
    if (inp.hand) lim = Math.min(P.maxSteer, lim * 1.8);     // ручник — срыв в занос, угол можно больше
    const target = -inp.steer * lim;
    this.steerAngle += (target - this.steerAngle) * Math.min(1, dt * P.steerResponse);

    // продольное ускорение: тяга падает к максималке по параболе
    let a = 0;
    if (inp.gas) a = vf >= -0.5 ? P.accel * (1 - Math.pow(Math.min(1, sp / P.maxSpeed), 2)) : P.brakeDecel;
    if (inp.brake) {
      if (vf > 0.4) a -= P.brakeDecel;
      else if (vf > -P.reverseMax) a -= P.reverseAccel * (1 - Math.abs(vf) / P.reverseMax);
    }
    const sgn = Math.sign(vf);
    const coasting = !inp.gas && !inp.brake;
    const resist = P.rolling + P.drag * vf * vf + (coasting ? P.coast : 0) + (inp.hand ? P.handDecel : 0);
    const before = vf;
    vf += a * dt - sgn * resist * dt;
    if (coasting && Math.sign(vf) !== sgn) vf = 0;           // не уходим в обратный ход от трения
    if (sp < 0.05 && coasting) vf = 0;
    this.af = (vf - before) / Math.max(dt, 1e-4);

    // поворот корпуса
    let yawT = (vf / P.wheelbase) * Math.tan(this.steerAngle);
    if (inp.hand) yawT *= 1 + P.handYawBoost;
    yawT = clamp(yawT, -P.maxYaw, P.maxYaw);
    this.yawRate += (yawT - this.yawRate) * Math.min(1, dt * P.yawResponse);
    this.heading += this.yawRate * dt;

    // скорость в мире (по старому базису) → в новый базис, гасим боковую составляющую
    const wx = vf * fx + vl * lx, wz = vf * fz + vl * lz;
    fx = Math.sin(this.heading); fz = Math.cos(this.heading); lx = fz; lz = -fx;
    const nf = wx * fx + wz * fz;
    let nl = wx * lx + wz * lz;

    const speed = Math.hypot(nf, nl);
    this.drifting = !!P.drift && speed > P.driftSpeedMin && Math.abs(nl) / Math.max(speed, 1) > P.slipThreshold;
    let grip = inp.hand ? P.gripHand : P.grip;
    if (this.drifting) grip *= P.slipGripFactor + (inp.hand ? 0 : 0.3);
    nl *= Math.exp(-grip * dt);

    this.vx = nf * fx + nl * lx; this.vz = nf * fz + nl * lz;
    this.vf = nf; this.vl = nl;
    this.x += this.vx * dt; this.z += this.vz * dt;
  }

  // Вход в занос: ручник + руль, либо долгий газ с рулём до упора (силовой занос).
  _tryDrift(dt, inp, vf) {
    const P = this.P;
    if (this.slide || vf < P.driftSpeedMin) { this.kick = 0; return; }
    this.kick = inp.gas && Math.abs(inp.steer) > 0.95 && vf > 14 ? this.kick + dt : 0;
    if (Math.abs(inp.steer) < 0.35 || !(inp.hand || this.kick > P.kickTime)) return;
    this.slide = -Math.sign(inp.steer);
    this.slip = clamp(this.slide * wrap(this.heading - Math.atan2(this.vx, this.vz)), 0, P.driftAngle);
    this.slideTime = this.counterTime = this.kick = 0;
  }

  // Управляемый занос: руль в поворот — угол и дуга больше, контрруль — меньше, отпустил газ — машина выравнивается.
  _drift(dt, inp) {
    const P = this.P, d = this.slide;
    let speed = Math.hypot(this.vx, this.vz), course = Math.atan2(this.vx, this.vz);
    const into = clamp(-inp.steer * d, -1, 1);
    const hold = (inp.gas || inp.hand) && !inp.brake;
    this.slideTime += dt;
    this.counterTime = into < -0.6 ? this.counterTime + dt : 0;

    const target = hold ? P.driftAngle * clamp(0.7 + 0.4 * into, 0.25, 1.1) : 0;
    this.slip += (target - this.slip) * Math.min(1, dt * P.driftResponse);

    const turn = Math.min(1.6, (P.latAccel * P.driftGrip) / Math.max(speed, 1)) * clamp(0.65 + 0.45 * into, 0.15, 1.1);
    course += d * turn * Math.min(1, this.slip / 0.3) * dt;

    let a = -P.rolling - speed * Math.sin(this.slip) * P.driftDrag;
    if (inp.gas) a += P.accel * 0.6 * (1 - Math.pow(Math.min(1, speed / P.maxSpeed), 2));
    else a -= P.coast;
    if (inp.brake) a -= P.brakeDecel * 0.6;
    if (inp.hand) a -= P.handDecel * 0.5;
    speed = Math.max(0, speed + a * dt);

    const heading = course + d * this.slip;
    const turned = wrap(heading - this.heading);
    this.yawRate = clamp(turned / dt, -P.maxYaw, P.maxYaw);
    this.heading += this.yawRate * dt;

    this.vx = Math.sin(course) * speed; this.vz = Math.cos(course) * speed;
    this.vf = speed * Math.cos(this.heading - course);
    this.vl = -speed * Math.sin(this.heading - course);
    this.af = a;
    const wheel = clamp(-d * this.slip - inp.steer * 0.25, -P.maxSteer, P.maxSteer);   // колёса в контрруле
    this.steerAngle += (wheel - this.steerAngle) * Math.min(1, dt * P.steerResponse);
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.drifting = this.slip > 0.12;

    const spun = Math.abs(wrap(this.heading - course)) > 1.4;                          // удар развернул машину
    if (speed < P.driftSpeedMin || spun || this.counterTime > 0.3 || (this.slideTime > 0.4 && this.slip < 0.1)) this.slide = 0;
  }
}