import { buildExpansion } from './expansion.js';
import { CONFIG } from './config.js';
import { Scatter } from './scatter.js';
import { HeightField, Slabs } from './terrain.js';
import { zoneOf, lineCoord, blockCenter, mulberry32, N, HALF, inProm } from './layout.js';
import { ZONES, FRAMES, fillBlock } from './districts.js';
import { buildEdges } from './edges.js';
import { lotAt, reservedRect, buildTuningLot } from './tuning-lot.js';

const W = CONFIG.world;
const PI2 = Math.PI / 2;
const SW_Y = 0.12, YARD_Y = 0.16;

// Особые кварталы: парки, дрифт-площадка
const SPECIAL = { '1,2': 'park', '10,3': 'park', '5,0': 'park', '7,5': 'park', '2,9': 'drift' };

// Магазины: ox/oz — сторона фасада (там нет фонарей и остановок), solid — твёрдые стены
const SHOPS = {
  '11,5': { key: 'b_salon', x: 440, z: -31, rot: 0, off: 11, ox: 0, oz: 1,
    reserved: [414, -66, 466, -14], solid: [425.9, -48, 454.1, -26] },   // перед фасадом своя парковка
  '5,5': { key: 'b_skin', x: -21, z: -30, rot: PI2, off: 9, ox: 1, oz: 0,
    reserved: [-28, -38, -14, -22], solid: [-28, -38, -14, -22] },
};

function buildRoads(sc) {
  const cells = new Set(), C = (v) => Math.round(v / W.tile);
  const R = W.ringOffset, lines = [-R, R];
  for (let k = 0; k <= N; k++) lines.push(lineCoord(k));
  for (const v of lines) {
    for (let u = -R; u <= R; u += W.tile) { cells.add(`${C(v)},${C(u)}`); cells.add(`${C(u)},${C(v)}`); }
  }
  for (const key of [...cells]) {               // внутренние улицы промзоны убираем
    const [x, z] = key.split(',').map((n) => n * W.tile);
    if (inProm(x, z)) cells.delete(key);
  }
  const nodes = CONFIG.roadNodes;
  const zRot = CONFIG.roadStraightAxis === 'z' ? 0 : PI2, xRot = CONFIG.roadStraightAxis === 'z' ? PI2 : 0;
  for (const key of cells) {
    const [cx, cz] = key.split(',').map(Number);
    const n = cells.has(`${cx},${cz - 1}`), s = cells.has(`${cx},${cz + 1}`);
    const w = cells.has(`${cx - 1},${cz}`), e = cells.has(`${cx + 1},${cz}`);
    const cnt = n + s + w + e;
    let node = nodes.cross, rot = 0;
    if (cnt === 4) { node = nodes.cross; }
    else if (cnt === 3) {                       // T: «ножка» (по умолчанию на +Z) смотрит туда, где нет пропуска
      node = nodes.t;
      const dx = (e ? 0 : 1) + (w ? 0 : -1), dz = (s ? 0 : 1) + (n ? 0 : -1);   // сторона без соседа
      rot = Math.atan2(-dx, -dz);               // ножка — напротив отсутствующей стороны
    } else if (cnt === 2 && !((n && s) || (e && w))) {   // угол: по умолчанию соединяет +X и +Z
      node = nodes.turn;
      rot = e && s ? 0 : n && e ? PI2 : w && n ? Math.PI : 3 * PI2;
    } else if (cnt <= 2 && (n || s) && !(e || w)) { node = nodes.straight; rot = zRot; }   // прямая и тупики
    else if (cnt <= 2 && (e || w) && !(n || s)) { node = nodes.straight; rot = xRot; }
    sc.add('roads', node, cx * W.tile, -0.2, cz * W.tile, rot);   // асфальт модели на высоте 0.2 → в ноль
  }
}

export function buildCity({ scene, assets, colliders, culler, log }) {
  const t0 = performance.now();
  const sc = new Scatter(scene, assets, culler), hf = new HeightField(), slabs = new Slabs(scene, culler, hf);
  const rng = mulberry32(20261220);
  const map = { blocks: [], buildings: [], parkings: [], pois: [], places: {} };   // данные для мини-карты

  buildRoads(sc);

  // запоминаем, где стоят здания — для телепортов Dev-панели
  const add = sc.add.bind(sc);
  sc.add = (key, node, x, y, z, rot = 0, o) => {
    if (key.startsWith('b_') && !map.places[key]) map.places[key] = { x, z, rot, off: sc.info(key).size.z / 2 + 6 };
    return add(key, node, x, y, z, rot, o);
  };

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const bx = blockCenter(i), bz = blockCenter(j), zone = zoneOf(i, j);
      const kind = SPECIAL[`${i},${j}`] || 'normal';
      const zoneKey = kind === 'park' ? 'park' : kind === 'drift' ? 'drift'
        : (zone === 'industrial' && j >= 10 ? 'port' : zone);
      const Z = ZONES[zoneKey];
      if (inProm(bx, bz)) continue;              // здесь склад и АЗС (expansion.js)
      map.blocks.push({ x: bx, z: bz, sidewalk: Z.sidewalk, yard: Z.yardColor });
      slabs.add(bx - 30, bz - 30, bx + 30, bz + 30, 0, SW_Y, Z.sidewalk);
      slabs.add(bx - 26, bz - 26, bx + 26, bz + 26, 0, YARD_Y, Z.yardColor);

      const nz = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]
        .filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N).map(([a, b]) => zoneOf(a, b));
      const r2 = mulberry32(i * 7919 + j * 104729 + 17);
      const lot = lotAt(i, j);
      const shop = SHOPS[`${i},${j}`];
      fillBlock({ sc, slabs, col: colliders, map, bx, bz, rng: r2, zone, zoneKey, kind, neighborZones: nz,
        reserved: lot ? [reservedRect(lot, bx, bz)] : shop ? [shop.reserved] : [] });
      streetFurniture(sc, colliders, bx, bz, rng, lot || shop);
      if (shop) {
        const [x0, z0, x1, z1] = shop.solid;
        sc.add(shop.key, null, shop.x, YARD_Y, shop.z, shop.rot, { center: true });
        map.places[shop.key].off = shop.off;     // точка входа у фасада, а не на дороге
        colliders.addBox((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2);
        map.buildings.push(shop.solid);
      }
      if (lot) buildTuningLot({ lot, bx, bz, scene, assets, culler, sc, col: colliders, map });
    }
  }

  const shops = [];
  for (const [key, p] of Object.entries(map.places)) if (/b_(supermarket|salon|skin)/.test(key))
    shops.push({ x: p.x + Math.sin(p.rot) * p.off, y: -0.02, z: p.z + Math.cos(p.rot) * p.off, rot: p.rot });
  buildExpansion({ sc, col: colliders, slabs, map, shops });
  buildEdges({ scene, sc, col: colliders, slabs, rng });
  slabs.flush(sc);
  sc.flush();

  const spawn = { x: 0, z: -40, heading: 0 };
  culler.updateAll(spawn.x, spawn.z);
  log.log(`Город: ${sc.total} объектов → ${sc.meshCount} instanced-мешей, ${culler.items.length} единиц культлинга, ${Math.round(performance.now() - t0)} мс`);
  // за линией берега дно плавно уходит вниз (пирс остаётся на своей высоте)
  const heightAt = (x, z) => {
    const h = hf.at(x, z);
    if (h > 0 || z <= W.shoreZ) return h;
    return -Math.min(CONFIG.water.maxDepth, 0.1 + (z - W.shoreZ) * CONFIG.water.slope);
  };
  return { heightAt, spawn, map };
}

// Фонари, светофоры на углах, знаки, остановки — по тротуару вокруг квартала.
function streetFurniture(sc, col, bx, bz, rng, lot) {
  for (const fr of FRAMES) {
    if (lot && fr.ox === lot.ox && fr.oz === lot.oz) continue;          // не загораживаем въезд на тюнинг
    for (const s of [-20, 0, 20]) {
      const x = bx + fr.ox * 29.2 + fr.tx * s, z = bz + fr.oz * 29.2 + fr.tz * s;
      sc.add('road_props', 'street_lamp', x, SW_Y, z, fr.rot);
      col.addCircle(x, z, 0.35);
    }
    if (rng() < 0.18) {                         // остановка
      const s = rng() < 0.5 ? -10 : 10, t = sc.info('road_props', 'bus_stop').size;
      const x = bx + fr.ox * 28.6 + fr.tx * s, z = bz + fr.oz * 28.6 + fr.tz * s;
      sc.add('road_props', 'bus_stop', x, SW_Y, z, fr.rot);
      col.addBox(x, z, fr.tx ? t.x / 2 : t.z / 2, fr.tx ? t.z / 2 : t.x / 2);
    }
    if (rng() < 0.35) {                         // дорожный знак
      const s = rng() < 0.5 ? -25 : 25;
      const x = bx + fr.ox * 29.4 + fr.tx * s, z = bz + fr.oz * 29.4 + fr.tz * s;
      sc.add('road_props', 'road_signs', x, SW_Y, z, fr.rot);
      col.addCircle(x, z, 0.3);
    }
  }
  for (const sx of [-1, 1]) {                   // светофоры на углах лицом к перекрёстку
    for (const sz of [-1, 1]) {
      const x = bx + sx * 28.5, z = bz + sz * 28.5;
      const rot = Math.atan2(bx + sx * 40 - x, bz + sz * 40 - z);
      sc.add('road_props', 'traffic_light', x, SW_Y, z, rot);
      col.addCircle(x, z, 0.4);
    }
  }
}
