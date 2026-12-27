import * as THREE from 'three';

// Дым из-под задних колёс и следы шин. Всё в пулах фиксированного размера — память не растёт.
const MARKS = 600, PUFFS = 32, WIDTH = 0.26;

function smokeTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export class DriftFx {
  constructor(scene) {
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage);
    const index = [];
    for (let i = 0; i < MARKS; i++) { const a = i * 4; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    geo.setAttribute('position', this.pos); geo.setIndex(index);
    const marks = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: 0x08080a, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -3,
    }));
    marks.frustumCulled = false;
    scene.add(marks);

    const map = smokeTexture();
    this.puffs = Array.from({ length: PUFFS }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xd8dade, transparent: true, depthWrite: false }));
      s.visible = false; scene.add(s);
      return { s, age: 1 };
    });
    this.mark = 0; this.puff = 0; this.timer = 0; this.last = [];
  }

  /** Разорвать след (смена машины, конец заноса). */
  cut() { this.last = []; }

  update(dt, car) {
    for (const p of this.puffs) {
      if (!p.s.visible) continue;
      p.age += dt / 0.9;
      if (p.age >= 1) { p.s.visible = false; continue; }
      p.s.position.y += dt * 0.7;
      p.s.scale.setScalar(0.7 + p.age * 2.2);
      p.s.material.opacity = 0.45 * (1 - p.age);
    }

    const b = car.body;
    if (!b.drifting || car.y < -0.05) { this.cut(); return; }
    this.timer += dt;
    const emit = this.timer > 0.05;
    if (emit) this.timer = 0;
    const sin = Math.sin(b.heading), cos = Math.cos(b.heading);
    car.visual.rear.forEach((w, i) => {
      const x = b.x + w.x * cos + w.z * sin, z = b.z - w.x * sin + w.z * cos;
      const prev = this.last[i];
      if (!prev) this.last[i] = { x, z };
      else {
        const dx = x - prev.x, dz = z - prev.z, len = Math.hypot(dx, dz);
        if (len > 0.3) {
          if (len < 4) this._quad(prev, x, z, (-dz / len) * WIDTH / 2, (dx / len) * WIDTH / 2, car.y + 0.03);
          this.last[i] = { x, z };
        }
      }
      if (emit) {
        const p = this.puffs[this.puff++ % PUFFS];
        p.age = 0; p.s.visible = true; p.s.material.opacity = 0.45; p.s.scale.setScalar(0.7);
        p.s.position.set(x + (Math.random() - 0.5) * 0.3, car.y + 0.3, z + (Math.random() - 0.5) * 0.3);
      }
    });
  }

  _quad(a, x, z, nx, nz, y) {
    const i = (this.mark++ % MARKS) * 4, p = this.pos;
    p.setXYZ(i, a.x + nx, y, a.z + nz); p.setXYZ(i + 1, a.x - nx, y, a.z - nz);
    p.setXYZ(i + 2, x + nx, y, z + nz); p.setXYZ(i + 3, x - nx, y, z - nz);
    p.needsUpdate = true;
  }
}