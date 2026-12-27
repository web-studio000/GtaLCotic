import * as THREE from 'three';
import { CONFIG } from './config.js';
import { cheap } from './perf.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _off = new THREE.Matrix4();

// Все статичные объекты города копятся здесь и в flush() превращаются в InstancedMesh
// по чанкам 100×100 м: один draw call на (чанк × модель × меш) вместо сотен клонов.
export class Scatter {
  constructor(scene, assets, culler, chunk = 100) {
    this.scene = scene; this.assets = assets; this.culler = culler; this.chunk = chunk;
    this.tpl = new Map(); this.list = [];
    this.total = 0; this.meshCount = 0;
  }

  template(file, node = null) {
    const key = `${file}/${node || ''}`;
    let t = this.tpl.get(key);
    if (t) return t;
    const obj = this.assets.spawn(file, node);
    obj.updateMatrixWorld(true);
    const parts = [];
    obj.traverse((o) => {
      if (o.isMesh && !o.isSkinnedMesh) parts.push({ geo: o.geometry, mat: cheap(o.material), matrix: o.matrixWorld.clone() });
    });
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    t = { key, parts, size, center, radius: Math.hypot(size.x, size.z) / 2 };
    this.tpl.set(key, t);
    return t;
  }

  /** Размер модели (после загрузки или заглушки). */
  info(file, node = null) { return this.template(file, node); }

  /** center: true — сдвинуть так, чтобы центр габарита по XZ оказался в (x,z) (для зданий). */
  add(file, node, x, y, z, rotY = 0, { center = false, scale = 1, sx = 1 } = {}) {
    const t = this.template(file, node);
    if (!t.parts.length) return;
    if (node && CONFIG.nodeYaw && CONFIG.nodeYaw[node]) rotY += CONFIG.nodeYaw[node];
    _q.setFromEuler(_e.set(0, rotY, 0));
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(scale * sx, scale, scale));
    if (center) m.multiply(_off.makeTranslation(-t.center.x, 0, -t.center.z));
    this.list.push({ t, m, x, z });
    this.total++;
  }

  flush() {
    const buckets = new Map();
    for (const p of this.list) {
      const S = p.t.key.includes('prop_tree') ? 50 : this.chunk;   // деревья — мелкими чанками
      const k = `${Math.floor(p.x / S)},${Math.floor(p.z / S)}|${p.t.key}`;
      let b = buckets.get(k);
      if (!b) { b = { t: p.t, items: [] }; buckets.set(k, b); }
      b.items.push(p);
    }
    for (const b of buckets.values()) {
      const n = b.items.length;
      let cx = 0, cz = 0;
      for (const p of b.items) { cx += p.x; cz += p.z; }
      cx /= n; cz /= n;
      let r = 0;
      for (const p of b.items) r = Math.max(r, Math.hypot(p.x - cx, p.z - cz));
      r += b.t.radius * 1.5 + 2;
      for (const part of b.t.parts) {
        const im = new THREE.InstancedMesh(part.geo, part.mat, n);
        for (let i = 0; i < n; i++) { _m.multiplyMatrices(b.items[i].m, part.matrix); im.setMatrixAt(i, _m); }
        im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
        im.computeBoundingSphere();
        im.matrixAutoUpdate = false;
        im.frustumCulled = true;
        im.receiveShadow = b.t.key.startsWith('roads/');
        this.scene.add(im);
        this.culler.addManual(im, cx, cz, r, b.t.key.includes('prop_tree') ? 100 : /^(road_props|city_yard|industrial_beach)/.test(b.t.key) ? 95 : Infinity);
        this.meshCount++;
      }
    }
    this.list = [];
  }
}
