// Статичные коллайдеры (прямоугольники и круги) в хэш-сетке. Машина = 3 круга-пробы вдоль корпуса.
export class Colliders {
  constructor(cell = 20) { this.cell = cell; this.g = new Map(); this.count = 0; }

  _put(item, x0, z0, x1, z1) {
    const s = this.cell;
    for (let cx = Math.floor(x0 / s); cx <= Math.floor(x1 / s); cx++)
      for (let cz = Math.floor(z0 / s); cz <= Math.floor(z1 / s); cz++) {
        const k = `${cx},${cz}`;
        let a = this.g.get(k);
        if (!a) { a = []; this.g.set(k, a); }
        a.push(item);
      }
    this.count++;
  }

  /** Прямоугольник по центру (x,z) с полуразмерами hx,hz. */
  addBox(x, z, hx, hz) { this._put({ t: 0, x, z, hx, hz }, x - hx, z - hz, x + hx, z + hz); }
  addCircle(x, z, r) { this._put({ t: 1, x, z, r }, x - r, z - r, x + r, z + r); }

  /** Доля отрезка (0…1) от машины до камеры, свободная от стен. Тонкие заборы и столбы камере не мешают. */
  sightLimit(x0, z0, x1, z1, pad = 0.6) {
    const s = this.cell, dx = x1 - x0, dz = z1 - z0;
    let best = 1;
    for (let cx = Math.floor((Math.min(x0, x1) - pad) / s); cx <= Math.floor((Math.max(x0, x1) + pad) / s); cx++)
      for (let cz = Math.floor((Math.min(z0, z1) - pad) / s); cz <= Math.floor((Math.max(z0, z1) + pad) / s); cz++)
        for (const o of this.g.get(`${cx},${cz}`) || []) {
          if (o.t !== 0 || Math.min(o.hx, o.hz) < 1) continue;
          const inside = Math.abs(x0 - o.x) < o.hx + pad && Math.abs(z0 - o.z) < o.hz + pad;
          const p = inside ? 0 : pad;                       // машина вплотную к стене — без запаса
          let near = 0, far = 1;
          for (const [from, d, c, h] of [[x0, dx, o.x, o.hx + p], [z0, dz, o.z, o.hz + p]]) {
            if (Math.abs(d) < 1e-6) { if (Math.abs(from - c) > h) far = -1; continue; }
            const a = (c - h - from) / d, b = (c + h - from) / d;
            near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
          }
          if (near <= far && near < best) best = near;
        }
    return best;
  }

  /** Выталкивает машину из препятствий, отражает скорость. Возвращает силу удара (м/с). */
  resolve(body, probe, restitution = 0.25) {
    const fx = Math.sin(body.heading), fz = Math.cos(body.heading), s = this.cell, pr = probe.radius;
    let impact = 0;
    for (const off of probe.offsets) {
      const px = body.x + fx * off, pz = body.z + fz * off;
      const c0x = Math.floor((px - pr) / s), c1x = Math.floor((px + pr) / s);
      const c0z = Math.floor((pz - pr) / s), c1z = Math.floor((pz + pr) / s);
      for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
        const a = this.g.get(`${cx},${cz}`);
        if (!a) continue;
        for (const o of a) {
          const qx = body.x + fx * off, qz = body.z + fz * off;
          let nx, nz, pen;
          if (o.t === 1) {
            const dx = qx - o.x, dz = qz - o.z, d = Math.hypot(dx, dz), rr = pr + o.r;
            if (d >= rr) continue;
            if (d < 1e-4) { nx = 1; nz = 0; } else { nx = dx / d; nz = dz / d; }
            pen = rr - d;
          } else {
            const cx2 = Math.max(o.x - o.hx, Math.min(o.x + o.hx, qx));
            const cz2 = Math.max(o.z - o.hz, Math.min(o.z + o.hz, qz));
            const dx = qx - cx2, dz = qz - cz2, d2 = dx * dx + dz * dz;
            if (d2 >= pr * pr) continue;
            if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = pr - d; }
            else {                                           // центр внутри коробки — выталкиваем по ближайшей грани
              const ex = o.hx - Math.abs(qx - o.x), ez = o.hz - Math.abs(qz - o.z);
              if (ex < ez) { nx = qx >= o.x ? 1 : -1; nz = 0; pen = ex + pr; }
              else { nx = 0; nz = qz >= o.z ? 1 : -1; pen = ez + pr; }
            }
          }
          body.x += nx * pen; body.z += nz * pen;
          const vn = body.vx * nx + body.vz * nz;
          if (vn < 0) {
            body.vx -= (1 + restitution) * vn * nx; body.vz -= (1 + restitution) * vn * nz;
            body.vf = body.vx * fx + body.vz * fz;
            body.yawRate *= 0.7;
            impact = Math.max(impact, -vn);
          }
        }
      }
    }
    return impact;
  }
}