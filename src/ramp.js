import * as THREE from 'three';

// Трамплин на прямой дороге x=0: заезд с низкого конца (+Z).
const X = 0, Z0 = 22, LEN = 8, W = 5, H = 1.6, T = 0.4, R = 1.0;
export const SLOPE = H / LEN;

export function createRamp(scene) {
  const a = Math.atan(SLOPE);
  const mat = new THREE.MeshLambertMaterial({ color: 0xe0701e });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W, T, Math.hypot(LEN, H)), mat);
  deck.rotation.x = -a;
  deck.position.set(X, H / 2 - Math.cos(a) * T / 2, Z0 + LEN / 2 + Math.sin(a) * T / 2);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(W, H - T, 0.3), mat);
  leg.position.set(X, (H - T) / 2, Z0 + LEN - 0.15);
  deck.receiveShadow = leg.receiveShadow = true;
  scene.add(deck, leg);
}

/** Высота настила в точке (0 — мимо трамплина). */
export function rampHeight(x, z) {
  if (Math.abs(x - X) > W / 2 || z < Z0 || z > Z0 + LEN) return 0;
  return (z - Z0) * SLOPE;
}

/** Борта и задний торец твёрдые, если машина ниже настила. */
export function blockRamp(b, y) {
  const cx = Math.max(X - W / 2, Math.min(X + W / 2, b.x));
  const cz = Math.max(Z0, Math.min(Z0 + LEN, b.z));
  if ((cz - Z0) * SLOPE - y < 0.45) return;          // низко или уже наверху — пропускаем
  let dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz), pen = R - d;
  if (d >= R) return;
  if (d < 1e-4) {                                    // центр внутри — выход через ближайшую грань
    const ex = W / 2 - Math.abs(b.x - X), ez = Z0 + LEN - b.z;
    dx = ex < ez ? Math.sign(b.x - X) || 1 : 0; dz = ex < ez ? 0 : 1;
    pen = Math.min(ex, ez) + R; d = 1;
  }
  const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz;
  b.x += nx * pen; b.z += nz * pen;
  if (vn < 0) { b.vx -= 1.25 * vn * nx; b.vz -= 1.25 * vn * nz; }
}
