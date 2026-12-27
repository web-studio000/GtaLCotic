import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Высота поверхности (бордюры, дворы, пирс) — машина поднимается на неё плавно.
export class HeightField {
  constructor(cell = 20) { this.cell = cell; this.g = new Map(); }
  add(x0, z0, x1, z1, h) {
    const s = this.cell, r = [x0, z0, x1, z1, h];
    for (let cx = Math.floor(x0 / s); cx <= Math.floor(x1 / s); cx++) {
      for (let cz = Math.floor(z0 / s); cz <= Math.floor(z1 / s); cz++) {
        const k = `${cx},${cz}`;
        let a = this.g.get(k);
        if (!a) { a = []; this.g.set(k, a); }
        a.push(r);
      }
    }
  }
  at(x, z) {
    const a = this.g.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`);
    let h = 0;
    if (a) for (const r of a) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3] && r[4] > h) h = r[4];
    return h;
  }
}

// Плиты (тротуары, дворы, пляж, пирс, лес-подложка): сливаются в один меш на чанк с цветом в вершинах.
export class Slabs {
  constructor(scene, culler, hf, chunk = 100) {
    this.scene = scene; this.culler = culler; this.hf = hf; this.chunk = chunk;
    this.pieces = [];
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  }

  add(x0, z0, x1, z1, y0, y1, color, walk = true) {
    const S = this.chunk;
    const nx = Math.max(1, Math.ceil((x1 - x0) / S)), nz = Math.max(1, Math.ceil((z1 - z0) / S));
    const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let a = 0; a < nx; a++) {
      for (let b = 0; b < nz; b++) {
        const px0 = x0 + a * dx, pz0 = z0 + b * dz;
        this.pieces.push({ x0: px0, z0: pz0, x1: px0 + dx, z1: pz0 + dz, y0, y1, color });
        if (walk && y1 > 0.01) this.hf.add(px0, pz0, px0 + dx, pz0 + dz, y1);
      }
    }
  }

  // серые плиты рисуются плитами asphalt_pad / concrete_pad из parking_set (InstancedMesh, тайл до 30 м)
  _pads(sc) {
    const c = new THREE.Color(), hsl = {}, groups = new Map(), rest = [];
    for (const p of this.pieces) {
      c.set(p.color).getHSL(hsl, THREE.SRGBColorSpace);
      if (hsl.s > 0.2 || hsl.l > 0.82) { rest.push(p); continue; }
      const node = hsl.l < 0.4 ? 'asphalt_pad' : 'concrete_pad';
      const k = `${Math.floor(p.x0 / this.chunk)},${Math.floor(p.z0 / this.chunk)},${node}`;
      let g = groups.get(k);
      if (!g) { g = { node, list: [] }; groups.set(k, g); }
      const nx = Math.ceil((p.x1 - p.x0) / 30), nz = Math.ceil((p.z1 - p.z0) / 30);
      const w = (p.x1 - p.x0) / nx, d = (p.z1 - p.z0) / nz, sy = Math.max(p.y1 - p.y0, 0.02) / 0.1;
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
        g.list.push(new THREE.Matrix4().makeScale(w / 30, sy, d / 30)
          .setPosition(p.x0 + w * (a + 0.5), p.y1 - 0.1 * sy, p.z0 + d * (b + 0.5)));
      }
    }
    const m = new THREE.Matrix4();
    for (const g of groups.values()) {
      for (const part of sc.template('parking_set', g.node).parts) {
        const im = new THREE.InstancedMesh(part.geo, part.mat, g.list.length);
        g.list.forEach((t, i) => im.setMatrixAt(i, m.multiplyMatrices(t, part.matrix)));
        im.computeBoundingSphere();
        im.receiveShadow = true;
        this.scene.add(im);
        const s = im.boundingSphere;
        this.culler.addManual(im, s.center.x, s.center.z, s.radius);
      }
    }
    this.pieces = rest;
  }

  flush(sc) {
    this._pads(sc);
    const groups = new Map(), S = this.chunk;
    for (const p of this.pieces) {
      const cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
      const k = `${Math.floor(cx / S)},${Math.floor(cz / S)}`;
      let g = groups.get(k);
      if (!g) { g = { cx, cz, list: [] }; groups.set(k, g); }
      g.list.push(p);
    }
    const c = new THREE.Color();
    for (const g of groups.values()) {
      const geos = g.list.map((p) => {
        const geo = new THREE.BoxGeometry(p.x1 - p.x0, p.y1 - p.y0, p.z1 - p.z0);
        geo.translate((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, (p.z0 + p.z1) / 2);
        c.set(p.color);
        const n = geo.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return geo;
      });
      const mesh = new THREE.Mesh(mergeGeometries(geos), this.mat);
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.culler.addManual(mesh, g.cx, g.cz, 90);
    }
    this.pieces = [];
  }
}
