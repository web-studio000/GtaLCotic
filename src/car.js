import { CONFIG } from './config.js';
import { VehicleBody } from './vehicle-body.js';
import { rampHeight, blockRamp, SLOPE } from './ramp.js';

// Одна машина игрока: физика берётся из config.cars[key].phys (поверх config.physics),
// пробы столкновений подгоняются под реальные габариты модели.
export class Car {
  constructor(visual, key) {
    this.key = key;
    this.visual = visual;
    this.P = { ...CONFIG.physics, ...((CONFIG.cars[key] && CONFIG.cars[key].phys) || {}) };
    this.body = new VehicleBody(this.P);
    this.probe = makeProbe(visual.size);
    this.impact = 0;
    this.y = 0;
    this.vy = 0; this.air = false; this.onRamp = false;
    visual.root.rotation.order = 'YXZ';              // наклон вдоль корпуса после курса
    this.blob = visual.root.children.find((o) => o.isMesh && o.material.isMeshBasicMaterial);
  }

  setPose(x, z, heading = 0, heightAt = null) {
    Object.assign(this.body, { x, z, heading, vx: 0, vz: 0, vf: 0, vl: 0, yawRate: 0, steerAngle: 0 });
    this.y = heightAt ? heightAt(x, z) : 0;
    this.vy = 0; this.air = false; this.onRamp = false;
    this.visual.root.rotation.x = 0;
    if (this.blob) this.blob.visible = true;
    this.visual.update(0.016, this.body, this.y);
  }

  update(dt, input, colliders, heightAt) {
    const steps = dt > 1 / 45 ? 2 : 1, h = dt / steps;
    this.impact = 0;
    for (let i = 0; i < steps; i++) {
      if (this.air) {                                // в полёте руль и газ не действуют
        this.body.x += this.body.vx * h; this.body.z += this.body.vz * h;
        this.body.yawRate = this.body.af = 0;
      } else this.body.step(h, input);
      blockRamp(this.body, this.y);
      this.impact = Math.max(this.impact, colliders.resolve(this.body, this.probe, this.P.restitution));
    }
    const b0 = this.body;
    const gh = heightAt ? heightAt(b0.x, b0.z) : 0;
    const rh = rampHeight(b0.x, b0.z);
    const onRamp = !this.air && rh > 0 && rh - this.y < 0.45;
    if (this.onRamp && !onRamp && b0.vz * SLOPE > 1) this.air = true;   // сорвались с верха
    if (onRamp) {
      this.y = rh;
      this.vy = Math.max(-8, Math.min(8, b0.vz * SLOPE));
    } else if (this.air) {
      this.vy -= 14 * dt;
      this.y += this.vy * dt;
      if (this.y <= gh) { this.y = gh; this.vy = 0; this.air = false; }
    } else this.y += (gh - this.y) * Math.min(1, dt * 18);   // бордюры, пирс
    this.onRamp = onRamp;
    if (this.blob) this.blob.visible = !this.air;    // в прыжке остаётся только настоящая тень
    if (gh < 0) {                                   // в воде: вязко и медленно, но выехать можно
      const b = this.body, v = Math.hypot(b.vx, b.vz), max = CONFIG.water.maxSpeed;
      const k = Math.exp(-0.8 * dt) * (v > max ? Math.max(max / v, Math.exp(-4 * dt)) : 1);
      b.vx *= k; b.vz *= k; b.vf *= k;
    }
    this.visual.update(dt, this.body, this.y);
    const root = this.visual.root;
    const tilt = onRamp ? -Math.atan(SLOPE * Math.cos(b0.heading))
      : this.air ? -Math.atan2(this.vy, Math.max(8, Math.abs(b0.vf))) * 0.6 : 0;
    root.rotation.x += (tilt - root.rotation.x) * Math.min(1, dt * 10);
  }
}

// Круги-пробы вдоль корпуса: радиус по ширине, число и разнос по длине.
function makeProbe(size) {
  const radius = Math.max(0.8, Math.min(1.1, size.x * 0.5 * 0.92));
  const d = Math.max(0, size.z / 2 - radius);
  if (d > 4) {                                         // фура: пробы плотно по всей длине
    const n = Math.ceil((2 * d) / 1.6);
    return { offsets: Array.from({ length: n + 1 }, (_, i) => -d + (2 * d * i) / n), radius };
  }
  const offsets = d > 1.7 ? [-d, -d / 2, 0, d / 2, d] : [-d, 0, d];
  return { offsets, radius };
}
