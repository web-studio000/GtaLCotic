import { CONFIG } from './config.js';
import * as THREE from 'three';

const W = CONFIG.world;
const PI2 = Math.PI / 2;

// Границы мира: леса, промзона с ПО-2 и контейнерами, пляж с пирсом, море, невидимые стены.
// Игрок нигде не видит «обрыва»: за кольцевой всегда что-то есть, а туман скрывает дальнюю часть.
export const LOUNGERS = [];
export function buildEdges({ scene, sc, col, slabs, rng }) {
  const B = W.bound, SZ = W.shoreZ, R = 515;       // R — начало декора за границей
  const FAR = 620, DEEP = 45;                    // глубина леса за границей

  // --- подложка и море ---
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 2000).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x4c6b43 }));
  ground.position.set(0, -0.05, SZ - 1000);
  scene.add(ground);
  scene.add(createWater(SZ));

  // --- леса: север, запад (до промзоны), восток ---
  const tree = (x, z) => {
    const pine = rng() < 0.45;
    sc.add('nature_park', pine ? 'prop_tree_pine' : 'prop_tree_leaf', x, 0, z, rng() * 6.28, { scale: 0.85 + rng() * 0.5 });
  };
  const forest = (x0, z0, x1, z1) => {
    slabs.add(x0, z0, x1, z1, -0.04, 0.0, 0x3f6a3a, false);
    const sp = W.forestSpacing;
    for (let x = x0; x < x1; x += sp) for (let z = z0; z < z1; z += sp) tree(x + rng() * sp, z + rng() * sp);
  };
  forest(-R - DEEP, -R - DEEP, R + DEEP, -R);                 // север
  forest(-R - DEEP, -R, -R, 80);                       // запад, северная часть
  forest(R, -R, R + DEEP, SZ);                      // восток

  // --- ограждения вдоль внутренней кромки (за коллайдерами) ---
  const line = (f, n, x0, z0, x1, z1, rot) => {
    const w = sc.info(f, n).size.x, len = Math.hypot(x1 - x0, z1 - z0), cnt = Math.floor(len / w);
    for (let k = 0; k < cnt; k++) {
      const t = (k + 0.5) / cnt;
      sc.add(f, n, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, rot);
    }
  };
  line('road_props', 'road_barrier', -510, -B - 1, 510, -B - 1, 0);          // север
  line('road_props', 'road_barrier', -B - 1, -510, -B - 1, 80, PI2);         // запад (жилая часть)
  line('road_props', 'road_barrier', B + 1, -510, B + 1, 80, PI2);           // восток (жилая часть)
  line('nature_park', 'prop_bush_hedge', B + 1, 80, B + 1, SZ - 4, PI2);     // восток (пригород)
  // забор ПО-2: секции растянуты так, чтобы стоять встык от угла до угла
  const fw = sc.info('industrial_beach', 'prop_fence_po2').size.x;
  const fence = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), n = Math.ceil(len / fw);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      sc.add('industrial_beach', 'prop_fence_po2', x0 + dx * t, 0.05, z0 + dz * t, dx ? 0 : PI2, { sx: len / n / fw });
    }
    col.addBox((x0 + x1) / 2, (z0 + z1) / 2, dx ? len / 2 : 0.3, dx ? 0.3 : len / 2);
  };
  fence(-B, 80, -B, SZ);                                                      // запад (промзона)
  for (let x = -B; x < 0; x += 80) fence(x, 511.5, Math.min(x + 68, 0), 511.5); // порт: ворота 12 м

  // --- промзона за забором (запад, юг): бетон, контейнеры штабелями, бочки ---
  slabs.add(-R - 90, 80, -B, SZ, -0.04, 0.05, 0x7a7d82, false);
  const cs = sc.info('industrial_beach', 'prop_cargo_container').size;
  for (let x = -R - 80; x < -R - 8; x += cs.z + 0.6) {          // rot=PI2: длинная сторона вдоль X
    for (let z = 90; z < SZ - 12; z += cs.x + 1.2) {
      if (rng() < 0.97) continue;
      const h = 1 + Math.floor(rng() * 3);
      for (let k = 0; k < h; k++) sc.add('industrial_beach', 'prop_cargo_container', x, 0.05 + k * cs.y, z, PI2);
    }
  }
  forest(-R - 125, 80, -R - 90, SZ);              // лес за промзоной

  // --- порт (юго-запад): причал-бетон, контейнеры в 3 ряда с проездами, бочки ---
  slabs.add(-B, 510, 0, SZ, -0.04, 0.05, 0x8d9096, true);
  for (const zr of [524, 534, 548]) {
    for (let x = -490; x < -30; x += cs.x + 2) {
      if (rng() < 0.9) continue;
      const h = 1 + Math.floor(rng() * 3), z = zr + (rng() - 0.5);
      for (let k = 0; k < h; k++) sc.add('industrial_beach', 'prop_cargo_container', x, 0.05 + k * cs.y, z, 0);
      col.addBox(x, z, cs.x / 2, cs.z / 2);
    }
  }
  for (let x = -480; x < -20; x += 36) {
    sc.add('industrial_beach', 'prop_barrel_pallet', x + rng() * 6, 0.05, 541, 0);
  }
  line('road_props', 'road_barrier', -B, SZ - 1.5, 0, SZ - 1.5, 0);          // кромка причала
  col.addBox(-B / 2, SZ - 1.5, B / 2, 0.4);
  col.addBox(0, SZ + CONFIG.water.reach / 2, 0.4, CONFIG.water.reach / 2);   // под водой у торца причала

  // --- пляж (юго-восток) ---
  slabs.add(0, 517.5, B, 522, -0.04, 0.12, 0xb9bcc2, true);   // тротуар вдоль пляжа
  LOUNGERS.length = 0;
  slabs.add(0, 510, B, SZ, -0.04, 0.05, 0xe3d3a1, true);
  slabs.add(0, SZ - 6, B, SZ, -0.1, 0.0, 0xcdb985, false); // мокрая полоса у воды
  for (let x = 16; x < B - 6; x += 11) {
    for (const zr of [526, 540]) {
      const z = zr + (rng() - 0.5) * 6, xx = x + (rng() - 0.5) * 3;
      sc.add('industrial_beach', 'prop_beach_umbrella', xx, 0.05, z, rng() * 6.28);
      col.addCircle(xx, z, 0.4);
      for (const sx of [-1.6, 1.6]) {
        sc.add('industrial_beach', 'prop_beach_lounger', xx + sx, 0.05, z + 0.3, 0);
        LOUNGERS.push({ x: xx + sx, z: z + 0.3 });
      }
    }
  }
  for (let x = 6; x < B - 4; x += 15) tree(x + rng() * 6, 512 + rng() * 3);   // пальмы/деревья у дороги

  // --- пирс (x≈300): настил, фонари; ездить можно, падать в воду нельзя ---
  const px = 300, pz0 = 510, pz1 = 612;
  slabs.add(px - 3, pz0, px + 3, pz1, -0.1, 0.4, 0x8b6b45, true);
  for (let z = pz0 + 14; z < pz1 - 4; z += 20) {
    for (const sx of [-1, 1]) sc.add('nature_park', 'prop_lamp_park', px + sx * 2.6, 0.4, z, sx > 0 ? -PI2 : PI2);
  }
  sc.add('industrial_beach', 'prop_beach_lounger', px, 0.4, pz1 - 2, 0);

  // --- невидимые стены по границе (на юге — в море, а не на берегу) ---
  const T = 4, sea = SZ + CONFIG.water.reach;                    // T — толщина
  col.addBox(0, -B - T, FAR, T);                                 // север
  col.addBox(-B - T, (sea - B) / 2, T, (sea + B) / 2 + T);       // запад
  col.addBox(B + T, (sea - B) / 2, T, (sea + B) / 2 + T);        // восток
  const gx0 = px - 3.5, gx1 = px + 3.5;                          // юг: разрыв под пирс
  col.addBox((-FAR + gx0) / 2, sea + T, (gx0 + FAR) / 2, T);
  col.addBox((gx1 + FAR) / 2, sea + T, (FAR - gx1) / 2, T);
  col.addBox(px - 3.3, (SZ + pz1) / 2, 0.3, (pz1 - SZ) / 2);     // борта пирса
  col.addBox(px + 3.3, (SZ + pz1) / 2, 0.3, (pz1 - SZ) / 2);
  col.addBox(px, pz1 + 0.5, 3.6, 0.5);                           // конец пирса
}

// Море: один меш, волны считаются в шейдере (нормали + мелководье + пена) — без новых draw calls.
function createWater(shoreZ) {
  const time = { value: 0 };
  const mat = new THREE.MeshLambertMaterial({ color: 0x14618a });   // дешевле Standard
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.uniforms.uShore = { value: shoreZ };
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'uniform float uTime;\nuniform float uShore;\nvarying vec3 vW;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  float off = vW.z - uShore;
  diffuseColor.rgb = mix(vec3(0.05, 0.36, 0.34), diffuseColor.rgb, smoothstep(0.0, 45.0, off));
  float foam = (1.0 - smoothstep(0.3, 2.6, off + sin(vW.x * 0.35 + uTime * 1.4) * 0.6)) * step(0.0, off);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8), foam);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  vec2 p = vW.xz;
  float a = p.x * 0.31 + p.y * 0.17 + uTime * 1.1;
  float b = p.x * -0.23 + p.y * 0.41 + uTime * 1.5;
  float c = p.x * 0.97 + p.y * 0.73 - uTime * 2.3;
  vec2 g = cos(a) * vec2(0.31, 0.17) * 0.28 + cos(b) * vec2(-0.23, 0.41) * 0.2 + cos(c) * vec2(0.97, 0.73) * 0.06;
  normal = normalize((viewMatrix * vec4(-g.x, 1.0, -g.y, 0.0)).xyz);`);
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000).rotateX(-Math.PI / 2), mat);
  water.position.set(0, -0.35, shoreZ + 1500);
  water.onBeforeRender = () => { time.value = (performance.now() / 1000) % 1000; };
  return water;
}
