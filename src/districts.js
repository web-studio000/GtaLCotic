// Наполнение кварталов по районам. Здания ставятся по периметру лицом к улице,
// двор заполняется декором, по периметру — заборы/живая изгородь с «воротами».
import { CONFIG } from './config.js';

const H = 26;       // половина внутренней области квартала (30 − тротуар 4)
const Y = 0.16;     // высота двора над землёй
const PI2 = Math.PI / 2;

export const FRAMES = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([ox, oz]) => ({
  ox, oz, tx: Math.abs(oz), tz: Math.abs(ox), rot: Math.atan2(ox, oz), // лицом к улице: перед модели = +Z
}));

// ---- справочники декора ----
const P = (f, n, w, s) => ({ f, n, w, s });
const BENCH = P('nature_park', 'prop_bench_bin', 3, 'box');
const TREE_L = P('nature_park', 'prop_tree_leaf', 3, 0.5);
const TREE_P = P('nature_park', 'prop_tree_pine', 2, 0.5);
const BUSH = P('nature_park', 'prop_bush_hedge', 2, 'box');
const PLAMP = P('nature_park', 'prop_lamp_park', 1, 0.3);
const FLOWER = P('city_yard', 'prop_flowerbed_concrete', 2, 'box');
const DUMP = P('city_yard', 'prop_dumpster_wheel', 2, 'box');
const ELECTRO = P('city_yard', 'prop_electro_box', 1, 'box');
const HYDRANT = P('city_yard', 'prop_hydrant_manhole', 1, 0.25);
const CONTAINER = P('industrial_beach', 'prop_cargo_container', 1, 'box');       // контейнеры — редкость, не сплошной штабель
const CONTAINER_PORT = P('industrial_beach', 'prop_cargo_container', 2, 'box');
const BARREL = P('industrial_beach', 'prop_barrel_pallet', 3, 'box');

const B = (f, w) => ({ f, w });

export const ZONES = {
  center: {
    sidewalk: 0xb8bbc1, yardColor: 0x8d9299, gap: [0, 2], skip: 0.02,
    buildings: [B('b_federation', 2), B('b_office_a', 5), B('b_office_b', 5), B('b_police', 0.7)],
    yard: [FLOWER, BENCH, TREE_L, ELECTRO, PLAMP, P('city_yard', 'prop_dumpster_wheel', 0.6, 'box')],
    yardCount: [3, 7], billboard: 0.35, fence: null, parking: 0.5,
  },
  residential: {
    sidewalk: 0xb2b5ba, yardColor: 0x6b8f58, gap: [1, 3], skip: 0.05,
    buildings: [B('b_apartment_a', 5), B('b_apartment_b', 5), B('b_supermarket', 0.9), B('b_police', 0.3), B('b_hospital', 0.6), B('b_bank', 0.6)],
    yard: [BENCH, DUMP, ELECTRO, FLOWER, HYDRANT, TREE_L, TREE_L, TREE_P, BUSH],
    yardCount: [10, 18], billboard: 0.15, fence: null, parking: 0.7,
  },
  industrial: {
    sidewalk: 0xa3a6ab, yardColor: 0x6a6d72, gap: [1, 4], skip: 0.03,
    buildings: [B('b_apartment_a', 2), B('b_apartment_b', 3), B('b_supermarket', 0.6), B('b_hospital', 3), B('b_bank', 2)],
    yard: [CONTAINER, BARREL, BARREL, DUMP, ELECTRO],
    yardCount: [5, 9], billboard: 0.05,
    fence: null,
  },
  port: {
    sidewalk: 0xa3a6ab, yardColor: 0x75787d, gap: [1, 4], skip: 0.03,
    buildings: [B('b_apartment_a', 2), B('b_apartment_b', 3), B('b_supermarket', 0.6), B('b_hospital', 3), B('b_bank', 2)],
    yard: [CONTAINER_PORT, BARREL, BARREL, ELECTRO],
    yardCount: [5, 9], billboard: 0,
    fence: null,
  },
  suburb: {
    sidewalk: 0xbdbfc2, yardColor: 0x7fa860, gap: [3, 7], skip: 0.05,
    buildings: [B('b_cottage', 5), B('b_cottage_b', 4)],
    yard: [TREE_L, TREE_L, TREE_P, BUSH, BENCH, FLOWER, P('industrial_beach', 'prop_beach_lounger', 0.5, 'box')],
    yardCount: [6, 12], billboard: 0.03, parking: 0.25,
    fence: null,
  },
  park: {
    sidewalk: 0xb5b8bd, yardColor: 0x5f9c4e, yardCount: [34, 44],
    yard: [TREE_L, TREE_L, TREE_P, TREE_L, BENCH, PLAMP, BUSH, FLOWER],
  },
  drift: { sidewalk: 0xa3a6ab, yardColor: 0x45484d },
};

// ---- утилиты ----
const overlap = (occ, r, m) => occ.some((o) => r[0] - m < o[2] && r[2] + m > o[0] && r[1] - m < o[3] && r[3] + m > o[1]);
const randIn = (rng, [a, b]) => a + rng() * (b - a);
function pickW(list, rng) {
  let t = 0;
  for (const e of list) t += e.w;
  let r = rng() * t;
  for (const e of list) { r -= e.w; if (r <= 0) return e; }
  return list[list.length - 1];
}
const odd = (rot) => Math.round(Math.abs(rot) / PI2) % 2 === 1;

function dropProp(c, e, x, z, rot, occ, margin) {
  const t = c.sc.info(e.f, e.n), o = odd(rot);
  let hx = (o ? t.size.z : t.size.x) / 2, hz = (o ? t.size.x : t.size.z) / 2;
  if (typeof e.s === 'number' && e.s > 0) { hx = hz = Math.max(Math.max(hx, hz) * 0.7, e.s); }
  if (x - hx < c.bx - H || x + hx > c.bx + H || z - hz < c.bz - H || z + hz > c.bz + H) return false;
  const rect = [x - hx, z - hz, x + hx, z + hz];
  if (overlap(occ, rect, margin)) return false;
  c.sc.add(e.f, e.n, x, Y, z, rot);
  if (e.s === 'box') c.col.addBox(x, z, hx, hz);
  else if (typeof e.s === 'number' && e.s > 0) c.col.addCircle(x, z, e.s);
  occ.push(rect);
  return true;
}

function pickZone(c) {
  const diff = c.neighborZones.filter((z) => z !== c.zone);
  if (diff.length && c.rng() < 0.12 * diff.length) return ZONES[diff[Math.floor(c.rng() * diff.length)]];
  return ZONES[c.zoneKey];
}

// ---- здания по периметру ----
function fillSide(c, fr, Z, occ) {
  const { sc, col, rng, bx, bz } = c;
  const minW = Math.min(...Z.buildings.map((e) => sc.info(e.f).size.x));
  let s = -H;
  while (s < H - minW) {
    if (rng() < Z.skip) { s += Z.gap[1] + rng() * 6; continue; }
    const Zb = pickZone(c);
    let placed = false;
    for (let a = 0; a < 4 && !placed; a++) {
      const e = pickW(Zb.buildings, rng), t = sc.info(e.f);
      const w = t.size.x, d = t.size.z;
      if (s + w > H + 0.01) continue;
      if (/b_(hospital|bank)/.test(e.f) && c.map.places[e.f]) continue;   // по одной на город
      const along = s + w / 2;
      const x = bx + fr.ox * (H - d / 2) + fr.tx * along;
      const z = bz + fr.oz * (H - d / 2) + fr.tz * along;
      const hx = fr.tx ? w / 2 : d / 2, hz = fr.tx ? d / 2 : w / 2;
      const rect = [x - hx, z - hz, x + hx, z + hz];
      if (overlap(occ, rect, 0.4)) continue;
      const sol = CONFIG.buildingSolids && CONFIG.buildingSolids[e.f];
      if (sol) {
        // здание с собственной парковкой: твёрдое — только корпус, въезд на парковку свободен
        const k = t.size.x / sol.ref[0];
        sc.add(e.f, null, x, Y - (sol.lowerAsphalt || 0) * k + 0.01, z, fr.rot, { center: true });
        const toWorld = (mx, mz) => {
          const lx = mx * k - t.center.x, lz = mz * k - t.center.z;
          return [x + lx * fr.oz + lz * fr.ox, z - lx * fr.ox + lz * fr.oz];
        };
        const aabb = (b) => {
          const p1 = toWorld(b[0], b[1]), p2 = toWorld(b[2], b[3]);
          return [Math.min(p1[0], p2[0]), Math.min(p1[1], p2[1]), Math.max(p1[0], p2[0]), Math.max(p1[1], p2[1])];
        };
        for (const b of sol.boxes) {
          const r = aabb(b);
          col.addBox((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2 - 0.1, (r[3] - r[1]) / 2 - 0.1);
          if (c.map) c.map.buildings.push(r);
        }
        for (const [cx, cz] of sol.circles || []) {
          const q = toWorld(cx, cz);
          col.addCircle(q[0], q[1], (sol.circleR || 0.5) * k);
        }
        // парковка: асфальт и разметка перед фасадом, заезд с улицы открыт
        const slab = (b, y0, y1, color) => { const r = aabb(b); c.slabs.add(r[0], r[1], r[2], r[3], y0, y1, color, false); };
        const lot = [-sol.ref[0] / 2, 8.6, sol.ref[0] / 2, sol.ref[1] / 2];
        slab(lot, Y, Y + 0.03, 0x3a3d42);
        for (let lx = -24; lx <= 24; lx += 3) {
          if (Math.abs(lx) < 5) continue;                       // центральный проезд
          slab([lx - 0.08, 9.5, lx + 0.08, 14.5], Y + 0.03, Y + 0.045, 0xe8e8e8);
        }
        if (c.map) c.map.parkings.push(aabb(lot));
      } else {
        sc.add(e.f, null, x, Y, z, fr.rot, { center: true });
        for (const [x0, z0, x1, z1] of CONFIG.buildingWalls[e.f] || [[-0.5, -0.5, 0.5, 0.5]]) {
          const lx = (x0 + x1) / 2 * w, lz = (z0 + z1) / 2 * d;
          const sx = (x1 - x0) * w / 2, sz = (z1 - z0) * d / 2;
          const cx = x + lx * fr.oz + lz * fr.ox, cz = z - lx * fr.ox + lz * fr.oz;
          const ax = fr.tx ? sx : sz, az = fr.tx ? sz : sx;
          col.addBox(cx, cz, ax, az);
          if (c.map) c.map.buildings.push([cx - ax, cz - az, cx + ax, cz + az]);
        }
      }
      if (c.map && e.f === 'b_supermarket')
        c.map.pois.push({ type: 'shop', x, z,
          mx: x + fr.ox * (d / 2 + 7), mz: z + fr.oz * (d / 2 + 7), heading: Math.atan2(fr.tx, fr.tz) });   // метка перед въездом
      occ.push(rect);
      // мелкий декор только у задней стены и подъезда
      const props = c.zoneKey === 'suburb' ? [[BENCH, -0.25], [FLOWER, 0.25]] : [[DUMP, -0.3], [BENCH, 0], [ELECTRO, 0.3]];
      for (const [p, k] of props) dropProp(c, p, x - fr.ox * (d / 2 + 1.8) + fr.tx * w * k, z - fr.oz * (d / 2 + 1.8) + fr.tz * w * k, fr.rot, occ, 0.2);
      s += w + randIn(rng, Z.gap);
      placed = true;
    }
    if (!placed) s += 4;
  }
}

// ---- забор / изгородь вдоль улицы с «воротами» ----
function fenceLine(c, fr, spec, solid) {
  const { sc, col, rng, bx, bz } = c;
  const t = sc.info(spec.f, spec.n), w = t.size.x, th = Math.max(t.size.z, 0.5);
  const off = H - 0.6, gate = (rng() * 2 - 1) * (H - 8);
  const px = bx + fr.ox * off, pz = bz + fr.oz * off;          // середина линии забора
  // вырезаем из стороны ворота и участки, занятые зданиями
  const cuts = [[gate - 5, gate + 5]];
  for (const r of solid) {
    const near = fr.tx ? r[1] < pz + th / 2 && r[3] > pz - th / 2 : r[0] < px + th / 2 && r[2] > px - th / 2;
    if (near) cuts.push(fr.tx ? [r[0] - bx, r[2] - bx] : [r[1] - bz, r[3] - bz]);
  }
  cuts.sort((p, q) => p[0] - q[0]);
  cuts.push([off, off]);
  const rects = [];
  let from = -off;
  for (const [a, b] of cuts) {
    const len = Math.min(a, off) - from;
    if (len > 0.6) {
      const n = Math.ceil(len / w), seg = len / n;             // секции встык, ровно по длине участка
      for (let k = 0; k < n; k++) {
        const s = from + seg * (k + 0.5);
        sc.add(spec.f, spec.n, px + fr.tx * s, Y, pz + fr.tz * s, fr.rot, { sx: seg / w });
      }
      const mid = from + len / 2, x = px + fr.tx * mid, z = pz + fr.tz * mid;
      const hx = fr.tx ? len / 2 : th / 2, hz = fr.tx ? th / 2 : len / 2;
      col.addBox(x, z, hx, hz);
      rects.push([x - hx, z - hz, x + hx, z + hz]);
    }
    from = Math.max(from, b);
  }
  return rects;
}

// ---- декор двора случайной россыпью ----
function yardDecor(c, Z, occ) {
  const n = Math.round(randIn(c.rng, Z.yardCount));
  let done = 0, tries = 0;
  while (done < n && tries < n * 10) {
    tries++;
    const e = pickW(Z.yard, c.rng);
    const rot = e.s === 'box' ? Math.floor(c.rng() * 4) * PI2 : c.rng() * Math.PI * 2;
    const x = c.bx + (c.rng() * 2 - 1) * (H - 1.5), z = c.bz + (c.rng() * 2 - 1) * (H - 1.5);
    if (dropProp(c, e, x, z, rot, occ, e.n === 'prop_cargo_container' ? 2.5 : 1)) done++;
  }
}

// ---- парковка во дворе: асфальт + белая разметка (занимает место, декор её обходит) ----
function parking(c, Z, occ) {
  if (!Z.parking || c.rng() >= Z.parking) return;
  const horiz = c.rng() < 0.5, w = horiz ? 22 : 11, d = horiz ? 11 : 22;
  for (let t = 0; t < 12; t++) {
    const x = c.bx + (c.rng() * 2 - 1) * (H - w / 2 - 1), z = c.bz + (c.rng() * 2 - 1) * (H - d / 2 - 1);
    const rect = [x - w / 2, z - d / 2, x + w / 2, z + d / 2];
    if (overlap(occ, rect, 1.5)) continue;
    c.slabs.add(rect[0], rect[1], rect[2], rect[3], Y, Y + 0.03, 0x3a3d42, false);
    const n = 6;
    for (let k = 0; k <= n; k++) {                         // белые линии мест
      const a = (k / n) * (horiz ? w : d) - (horiz ? w : d) / 2;
      if (horiz) c.slabs.add(x + a - 0.07, z - d / 2 + 0.6, x + a + 0.07, z + d / 2 - 0.6, Y + 0.03, Y + 0.045, 0xe8e8e8, false);
      else c.slabs.add(x - w / 2 + 0.6, z + a - 0.07, x + w / 2 - 0.6, z + a + 0.07, Y + 0.03, Y + 0.045, 0xe8e8e8, false);
    }
    occ.push(rect);
    if (c.map) c.map.parkings.push(rect.slice());
    return;
  }
}

function billboard(c, Z, occ) {
  if (c.rng() >= (Z.billboard || 0)) return;
  const fr = FRAMES[Math.floor(c.rng() * 4)];
  const t = c.sc.info('city_yard', 'prop_billboard_large');
  const s = (c.rng() * 2 - 1) * 14;
  const x = c.bx + fr.ox * (H - 0.7) + fr.tx * s, z = c.bz + fr.oz * (H - 0.7) + fr.tz * s;
  const hx = fr.tx ? t.size.x / 2 : t.size.z / 2, hz = fr.tx ? t.size.z / 2 : t.size.x / 2;
  const rect = [x - hx, z - hz, x + hx, z + hz];
  if (overlap(occ, rect, 0.3)) return;
  c.sc.add('city_yard', 'prop_billboard_large', x, Y, z, fr.rot);
  c.col.addBox(x, z, hx, hz);
  occ.push(rect);
}

// ---- дрифт-площадка: пустой асфальт, ограждение по краю, кольцо из отбойников ----
function driftLot(c) {
  const { sc, col, bx, bz } = c, occ = [];
  const t = sc.info('road_props', 'road_barrier'), w = t.size.x;
  FRAMES.forEach((fr, idx) => {
    for (let s = -H + w / 2; s <= H - w / 2 + 0.01; s += w) {
      if (Math.abs(s) < 7) continue; // въезды по центру каждой стороны
      const x = bx + fr.ox * (H - 0.8) + fr.tx * s, z = bz + fr.oz * (H - 0.8) + fr.tz * s;
      sc.add('road_props', 'road_barrier', x, Y, z, fr.rot);
      col.addBox(x, z, fr.tx ? w / 2 : 0.4, fr.tx ? 0.4 : w / 2);
    }
  });
  const R = 11, n = 14;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, x = bx + Math.cos(a) * R, z = bz + Math.sin(a) * R;
    sc.add('road_props', 'road_barrier', x, Y, z, -a + PI2);
    col.addCircle(x, z, 1.0);
  }
  for (const [dx, dz] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) {
    sc.add('industrial_beach', 'prop_barrel_pallet', bx + dx, Y, bz + dz, 0);
    col.addCircle(bx + dx, bz + dz, 0.8);
  }
}

export function fillBlock(c) {
  if (c.kind === 'drift') return driftLot(c);
  const Z = ZONES[c.zoneKey], occ = [...(c.reserved || [])];
  if (Z.buildings) {
    for (const fr of FRAMES) fillSide(c, fr, Z, occ);
    if (Z.fence) {
      const solid = occ.slice();
      for (const fr of FRAMES) occ.push(...fenceLine(c, fr, Z.fence, solid));
    }
    billboard(c, Z, occ);
    parking(c, Z, occ);
  }
  if (c.kind === 'park') return yardDecor(c, Z, occ);
  // во дворах только зелень и гидрант, без россыпи предметов
  const green = c.zoneKey === 'suburb' || c.zoneKey === 'residential';
  yardDecor(c, { yard: green ? [TREE_L, TREE_P, BUSH] : [HYDRANT, FLOWER], yardCount: green ? [5, 8] : [1, 3] }, occ);
}