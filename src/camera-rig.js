import * as THREE from 'three';
import { CONFIG } from './config.js';

// Камера: 3-е лицо / дальняя / капот. Курс и дистанция — на пружинах, стены подтягивают камеру ближе.
const MODES = [
  { label: '3-е лицо', dist: 1, height: 1 },
  { label: 'Дальняя', dist: 1.7, height: 1.8 },
  { label: 'Капот', hood: true },
];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// критически демпфированная пружина: мягко догоняет цель без раскачки
function spring(s, target, w, dt) {
  const x = s.x - target, temp = (s.v + w * x) * dt, e = Math.exp(-w * dt);
  s.v = (s.v - w * temp) * e;
  s.x = target + (x + temp) * e;
  return s.x;
}

export class CameraRig {
  constructor(camera) {
    this.cam = camera; this.mode = 0; this.fov = CONFIG.render.fov;
    this.baseDist = 7.2; this.baseH = 3.0; this.maxSpeed = CONFIG.physics.maxSpeed;
    this.yaw = { x: 0, v: 0 }; this.dist = { x: 7.5, v: 0 }; this.h = { x: 3, v: 0 };
    this.reach = 1; this.y = 0; this.size = { y: 1.4, z: 4.8 }; this.hoodY = 1.2;
  }

  get label() { return MODES[this.mode].label; }
  setMode(i) { this.mode = ((Math.trunc(i) % MODES.length) + MODES.length) % MODES.length; }

  /** Подстройка под габариты и скорость выбранной машины. */
  setCar(visual, maxSpeed) {
    const size = visual.size;
    this.size = size; this.hoodY = visual.hoodY; this.hoodZ = visual.hoodZ; this.maxSpeed = maxSpeed;
    this.baseDist = 2.4 + size.z * 0.98; this.baseH = 1.5 + size.y * 0.95;
  }

  update(dt, car, colliders) {
    const b = car.body, m = MODES[this.mode], snap = dt >= 1;
    const sp = Math.min(1, Math.abs(b.vf) / this.maxSpeed);
    this.y += (car.y - this.y) * (snap ? 1 : Math.min(1, dt * 8));
    let fov = CONFIG.render.fov + sp * 10 + (b.drifting ? 6 : 0);

    // в заносе камера смотрит между носом машины и направлением движения
    let aim = b.heading;
    if (b.vf > 4) aim += wrap(Math.atan2(b.vx, b.vz) - b.heading) * 0.55;
    const goalYaw = this.yaw.x + wrap(aim - this.yaw.x);
    if (snap) { this.yaw.x = goalYaw; this.yaw.v = 0; }
    const yaw = spring(this.yaw, goalYaw, 7, dt);

    if (m.hood) {
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading), o = this.size.z * (this.hoodZ || 0.22);
      this.cam.position.set(b.x + fx * o, car.y + this.hoodY, b.z + fz * o);
      this.cam.lookAt(b.x + fx * 30, car.y + this.hoodY - 1.2, b.z + fz * 30);
      fov += 6;
    } else {
      const goalD = this.baseDist * m.dist + sp * 3, goalH = this.baseH * m.height + sp * 0.6;
      if (snap) { this.dist.x = goalD; this.h.x = goalH; this.dist.v = this.h.v = 0; }
      const d = spring(this.dist, goalD, 5, dt), h = spring(this.h, goalH, 5, dt);
      const fx = Math.sin(yaw), fz = Math.cos(yaw);

      // стены: приближаемся сразу, отъезжаем плавно
      const free = colliders.sightLimit(b.x, b.z, b.x - fx * d, b.z - fz * d);
      this.reach = snap || free < this.reach ? free : this.reach + (free - this.reach) * Math.min(1, dt * 3);
      const near = d * this.reach, lift = (d - near) * 0.35;      // в тесноте поднимаемся над крышей
      this.cam.position.set(b.x - fx * near, this.y + h + lift, b.z - fz * near);
      const ahead = 4 * this.reach;
      this.cam.lookAt(b.x + fx * ahead, this.y + 1.2, b.z + fz * ahead);
    }

    this.fov += (fov - this.fov) * (snap ? 1 : Math.min(1, dt * 4));
    if (Math.abs(this.cam.fov - this.fov) > 0.05) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
}