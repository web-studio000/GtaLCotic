import { CONFIG } from './config.js';
import * as THREE from 'three';
import { PROM } from './layout.js';
// Промзона (склад дальнобойщиков + АЗС) и бухта. Всё статичное идёт через Scatter (InstancedMesh).
const H = Math.PI / 2, Y = 0.05;

// сдвиг группы объектов целиком: модели, коллизии и асфальт переезжают вместе
function shift(sc, col, slabs, dx, dz) {
  return {
    sc: { add: (f, n, x, y, z, r, o) => sc.add(f, n, x + dx, y, z + dz, r, o),
      info: (f, n) => sc.info(f, n), template: (f, n) => sc.template(f, n) },
    col: { addBox: (x, z, hx, hz) => col.addBox(x + dx, z + dz, hx, hz) },
    slabs: { add: (x0, z0, x1, z1, ...r) => slabs.add(x0 + dx, z0 + dz, x1 + dx, z1 + dz, ...r) },
  };
}

function tools({ sc, col }) {
  const rect = (x0, z0, x1, z1) => col.addBox((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2);
  const solid = (f, n, x, z, rot = 0, y = Y) => {
    const s = sc.info(f, n).size, side = Math.abs(Math.sin(rot)) > 0.7;
    sc.add(f, n, x, y, z, rot);
    col.addBox(x, z, (side ? s.z : s.x) / 2, (side ? s.x : s.z) / 2);
  };
  const fw = sc.info('industrial_beach', 'prop_fence_po2').size.x;
  const wall = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0, len = Math.abs(dx + dz), n = Math.ceil(len / fw);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      sc.add('industrial_beach', 'prop_fence_po2', x0 + dx * t, Y, z0 + dz * t, dx ? 0 : H, { sx: len / n / fw });
    }
    col.addBox((x0 + x1) / 2, (z0 + z1) / 2, dx ? len / 2 : 0.4, dx ? 0.4 : len / 2);
  };
  return { rect, solid, wall };
}

// АЗС: раньше (560, -30), теперь (-400, 368), фасадом к южной улице
function gasStation({ sc, col, slabs }) {
  const { rect, solid } = tools({ sc, col });
  // АЗС: фасад и колонки смотрят на дорогу (+Z), коллизии только у магазина, колонок и стелы
  const gx = 560, gz = -30;
  slabs.add(544, -46, 578, -10, -0.04, 0.08, 0x9a9da2, true);
  sc.add('gas_pack', 'gas_station_main', gx, 0.08, gz, 0);
  for (const [x0, z0, x1, z1] of [[-7.5, -9.1, 5, -1.2], [-7.5, 0.9, -2.5, 2.4], [2.5, 0.9, 7, 2.4],
    [-7.5, 5.1, -2.5, 6.6], [2.5, 5.1, 7, 6.6], [9, 5.1, 12, 5.9]]) rect(gx + x0, gz + z0, gx + x1, gz + z1);
  for (let x = 546; x <= 576; x += 4.25) solid('gas_pack', 'gas_station_fence', x, -45.8, 0, 0.08);
  for (const x of [544.2, 577.8]) for (let z = -43.7; z < -18; z += 4.25) solid('gas_pack', 'gas_station_fence', x, z, H, 0.08);

  solid('city_yard', 'prop_dumpster_wheel', 548, -42, 0, 0.08);
  solid('city_yard', 'prop_electro_box', 569, -41, 0, 0.08);
}

// Терминал: двор раньше (566, 56), теперь (-404, 296), ворота к северной улице
function truckYard({ sc, col, slabs }) {
  const { rect, solid, wall } = tools({ sc, col });
  // терминал: ворота (локально +Z) развёрнуты к дороге, склад внутри у задней стены
  const cx = 566, cz = 56;
  const local = (x0, z0, x1, z1) => rect(cx - x0, cz - z0 + 0.4, cx - x1, cz - z1 + 0.4);
  sc.add('truck_yard', null, cx, Y, cz, Math.PI, { center: true });
  // вырезаем из модели окружения её забор по периметру (всё выше асфальта в полосе 1.6 м)
  const v = new THREE.Vector3();
  for (const part of sc.template('truck_yard').parts) {
    const geo = part.geo, pos = geo.attributes.position, keep = [];
    const idx = geo.index ? geo.index.array : [...Array(pos.count).keys()];
    for (let i = 0; i < idx.length; i += 3) {
      let edge = true, top = 0;
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(pos, idx[i + k]).applyMatrix4(part.matrix);
        edge = edge && (Math.abs(v.x) > 36.7 || v.z < -39.7 || v.z > 40.5);
        top = Math.max(top, v.y);
      }
      if (!(edge && top > 0.2)) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    geo.setIndex(keep);
  }
  wall(528, 97.5, 604, 97.5); wall(528, 14.5, 528, 97.5); wall(604, 14.5, 604, 97.5);
  wall(528, 14.5, 541, 14.5); wall(561, 14.5, 604, 14.5);           // ворота 20 м
  solid('road_props', 'road_barrier', 537, 12);
  local(10, -13, 32, 6); local(-35, -34, -21, -27); local(-38, 7, -27, 17);
  slabs.add(541, 10, 561, 15, -0.04, 0.08, 0x45474c, true);       // заезд к воротам
  const wh = sc.info('b_warehouse').size, wx = 572, wz = 71;
  sc.add('b_warehouse', null, wx, Y, wz, H, { center: true });      // доки смотрят на ворота
  rect(wx - wh.z / 2, wz - wh.x * 0.4, wx + wh.z / 2, wz + wh.x / 2);

}

export function buildExpansion({ sc, col, slabs, map }) {
  const { x0, z0, x1, z1 } = PROM, yard = [x0 + 10, z0 + 10, x1 - 10, z1 - 10];
  slabs.add(...yard, -0.04, Y, 0x777b80, true);
  map.yards = [yard];
  gasStation(shift(sc, col, slabs, -960, 398));
  truckYard(shift(sc, col, slabs, -970, 240));
  const { solid } = tools({ sc, col });
  const cs = sc.info('industrial_beach', 'prop_cargo_container').size;
  for (let k = 0; k < 4; k++) solid('industrial_beach', 'prop_cargo_container', -345, 268 + k * (cs.z + 6));
  for (const x of [270, 285, 315, 330]) solid('nature_park', 'prop_bench_bin', x, 558);

  // бухта: два плавных мыса по бокам пирса; причал и кран
  for (const c of [150, 450]) for (let i = -9; i < 9; i++) {
    const d = 44 * Math.cos((i + 0.5) / 9 * H);
    slabs.add(c + i * 7, 561, c + i * 7 + 7, 562 + d, -0.6, Y, 0xe3d3a1, true);
  }
  sc.add('pier_pack', 'pier_platform', 300, 0, 617, 0);
  sc.add('pier_pack', 'pier_crane', -200, Y, 556, 0);
}
