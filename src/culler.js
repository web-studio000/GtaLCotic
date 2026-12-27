import * as THREE from 'three';

// Скрывает статичные объекты дальше dist (+ их радиус). Обновляет порциями, чтобы не нагружать кадр.
export class Culler {
  constructor(dist) { this.dist = dist; this.items = []; this.cursor = 0; this.slices = 5; }

  add(obj) {
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj);
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    this.items.push({ obj, x: c.x, z: c.z, r: Math.hypot(s.x, s.z) * 0.5 });
  }

  /** Для InstancedMesh/слитых мешей: центр и радиус задаём вручную. */
  addManual(obj, x, z, r, max = Infinity) { this.items.push({ obj, x, z, r, max }); }

  _test(it, cx, cz) {
    const dx = it.x - cx, dz = it.z - cz, lim = Math.min(this.dist, it.max ?? Infinity) + it.r;
    it.obj.visible = dx * dx + dz * dz < lim * lim;
  }

  updateAll(cx, cz) { for (const it of this.items) this._test(it, cx, cz); }

  update(cx, cz) {
    const n = this.items.length;
    if (!n) return;
    const per = Math.ceil(n / this.slices);
    for (let i = 0; i < per; i++) {
      this._test(this.items[this.cursor], cx, cz);
      this.cursor = (this.cursor + 1) % n;
    }
  }
}
