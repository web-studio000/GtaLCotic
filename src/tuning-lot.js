// Три тюнинг-центра: двор с забором (tuning_yard_fence.glb), здание СТО в глубине, триггер перед ним.
export const LOTS = [
  { i: 6, j: 5, ox: -1, oz: 0, name: 'У старта' },   // рядом со стартом, въезд с запада
];

const YW = 36, YD = 48, SHIFT = 1.5;   // размеры двора и сдвиг к улице
const BZ = -14, TRIGGER_Z = 0;         // здание и триггер (локально, +Z = въезд)

export const lotAt = (i, j) => LOTS.find((l) => l.i === i && l.j === j);

// локальные координаты двора → мир
function frame(l, bx, bz) {
  const cx = bx + l.ox * SHIFT, cz = bz + l.oz * SHIFT;
  const pt = (x, z) => [cx + x * l.oz + z * l.ox, cz - x * l.ox + z * l.oz];
  const rect = (x0, z0, x1, z1) => {
    const a = pt(x0, z0), b = pt(x1, z1);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  };
  return { cx, cz, pt, rect, rot: Math.atan2(l.ox, l.oz) };
}

// занятое место: застройка и деревья сюда не ставятся
export const reservedRect = (l, bx, bz) => frame(l, bx, bz).rect(-YW / 2 - 0.5, -YD / 2 - 0.5, YW / 2 + 0.5, YD / 2 + 2);

export function buildTuningLot({ lot, bx, bz, scene, assets, culler, sc, col, map }) {
  const f = frame(lot, bx, bz);

  const yard = assets.spawn('tuning_yard');
  yard.position.set(f.cx, 0, f.cz);
  yard.rotation.y = f.rot;
  yard.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
  scene.add(yard);
  culler.add(yard);

  // забор: зад, бока и две половины фасада; въезд 12 м по центру
  const wall = (x0, z0, x1, z1) => {
    const r = f.rect(x0, z0, x1, z1);
    col.addBox((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2, (r[3] - r[1]) / 2);
  };
  wall(-18, -24.2, 18, -23.7);
  wall(-18.2, -24, -17.7, 24);
  wall(17.7, -24, 18.2, 24);
  wall(-18, 23.6, -6, 24.2);
  wall(6, 23.6, 18, 24.2);

  // здание СТО в свободной задней части двора, фасадом к въезду
  const t = sc.info('b_tuning'), w = t.size.x, d = t.size.z;
  const [x, z] = f.pt(0, BZ);
  sc.add('b_tuning', null, x, 0.18, z, f.rot, { center: true });
  const r = f.rect(-0.5 * w, BZ - 0.501 * d, 0.437 * w, BZ + 0.429 * d);
  col.addBox((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2, (r[3] - r[1]) / 2);

  const [mx, mz] = f.pt(0, TRIGGER_Z);
  if (map) {
    map.buildings.push(r);
    map.parkings.push(f.rect(-YW / 2, -YD / 2, YW / 2, YD / 2));
    map.pois.push({ type: 'sto', x: mx, z: mz, mx, mz, heading: f.rot,
      name: lot.name, road: [bx + lot.ox * 40, bz + lot.oz * 40] });   // точка на улице напротив въезда
  }
}
