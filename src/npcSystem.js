// npcSystem.js — пешеходы: пул вокруг игрока, граф тротуаров, склейка в SkinnedMesh, сбивание, сигнал.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ASSETS_MANIFEST } from './assets_manifest.js';
import { N, blockCenter, inProm } from './layout.js';
import { LOUNGERS } from './edges.js';

const CITY = 12, BEACH = 3, POOL = CITY + BEACH;   // горожане + пляжники (только у моря)
const FAR = 110, SPAWN_MIN = 55, SPAWN_MAX = 102;
const LANE = 27.2;          // линия тротуара от центра квартала
const R = 0.32;             // радиус пешехода
const EXTRA = ['phone', 'watch', 'wave', 'flex', 'dance', 'work'];
const rand = (a, b) => a + Math.random() * (b - a);
const pickOf = (a) => a[(Math.random() * a.length) | 0];
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);

// ---------- npc_waypoints ----------
function buildWaypoints() {
  const nodes = [];
  const add = (x, z) => nodes.push({ x, z, links: [] }) - 1;
  const link = (a, b, cross = false) => {
    nodes[a].links.push({ to: b, cross });
    nodes[b].links.push({ to: a, cross });
  };
  const ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  const id = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (inProm(blockCenter(i), blockCenter(j))) continue;
    const a = ring.map(([x, z]) => add(blockCenter(i) + x * LANE, blockCenter(j) + z * LANE));
    a.forEach((n, k) => link(n, a[(k + 1) % 8]));
    id[j * N + i] = a;
    if (i && id[j * N + i - 1]) { const w = id[j * N + i - 1]; link(w[2], a[0], true); link(w[4], a[6], true); }   // переходы
    if (j && id[(j - 1) * N + i]) { const n = id[(j - 1) * N + i]; link(n[6], a[0], true); link(n[4], a[2], true); }
  }
  for (const z of [518.8, 520.7]) {                  // набережная / пляж
    let prev = -1;
    for (let x = 20; x <= 460; x += 22) {
      const n = add(x, z);
      if (prev >= 0) link(prev, n);
      prev = n;
    }
  }
  return nodes;
}

// ---------- модели: вся модель = 1 SkinnedMesh на материал ----------
function makeTemplate(src, clips, name) {
  const rig = src.clone(true);
  rig.position.set(0, 0, 0);
  rig.updateMatrixWorld(true);
  const meshes = [];
  rig.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const bones = [], groups = new Map();
  for (const m of meshes) {
    const bone = m.parent;
    let i = bones.indexOf(bone);
    if (i < 0) i = bones.push(bone) - 1;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const n = g.attributes.position.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) { si[v * 4] = i; sw[v * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (!groups.has(m.material)) groups.set(m.material, []);
    groups.get(m.material).push(g);
  }
  const parts = [];
  for (const [src2, list] of groups) {
    const mat = new THREE.MeshLambertMaterial({
      color: src2.color, map: src2.map, vertexColors: src2.vertexColors,
      emissive: src2.emissive, side: src2.side,
    });
    const geo = mergeGeometries(list);
    if (geo) parts.push({ geo, mat });
  }
  for (const m of meshes) {
    if (m.children.length) m.layers.set(31);   // не рисуем, но детей сохраняем
    else m.removeFromParent();
  }
  const box = new THREE.Box3();
  for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
  const clip = (s) => clips.find((c) => c.name === `${name}|${s}`);
  return {
    rig, parts, boneNames: bones.map((b) => b.name),
    scale: 1.75 / (box.max.y - box.min.y), lift: -box.min.y,
    idle: clip('idle'), walk: clip('walk'), fall: clip('hands_up'),
    extra: EXTRA.map(clip).filter(Boolean),
  };
}

function instantiate(t) {
  const rig = cloneRig(t.rig);
  rig.updateMatrixWorld(true);
  const bones = t.boneNames.map((n) => (rig.name === n ? rig : rig.getObjectByName(n)));
  const skeleton = new THREE.Skeleton(bones);
  for (const p of t.parts) {
    const sm = new THREE.SkinnedMesh(p.geo, p.mat);
    sm.castShadow = sm.receiveShadow = false;
    rig.add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(skeleton, new THREE.Matrix4());     // геометрия уже в координатах модели
    sm.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6); // дешёвый фрустум-куллинг
  }
  const root = new THREE.Group(), body = new THREE.Group(), fit = new THREE.Group();
  fit.scale.setScalar(t.scale);
  fit.position.y = t.lift * t.scale;
  fit.add(rig); body.add(fit); root.add(body);
  const mixer = t.walk ? new THREE.AnimationMixer(rig) : null;
  const act = (c) => (c && mixer ? mixer.clipAction(c) : null);
  const limbs = ['ThighL', 'ThighR', 'UpperArmL', 'UpperArmR']
    .map((n) => rig.getObjectByName(n)).filter(Boolean)
    .map((o) => ({ o, x: o.rotation.x }));
  return {
    root, body, mixer, limbs,
    acts: { idle: act(t.idle), walk: act(t.walk), fall: act(t.fall) },
    extra: t.extra.map(act),
  };
}

export function createNpcSystem({ scene, camera, world, colliders, getCar, audio }) {
  const nodes = buildWaypoints();
  const pool = [];
  let hornT = 0, horn = false, sunT = 0;
  const sunbathers = [];
  // отдыхающие: 8 статичных фигур переезжают на ближайшие занятые лежаки
  function sunbathe(b) {
    const near = b.z < 420 ? [] : LOUNGERS.filter((_, i) => i % 3 === 0)
      .map((l) => ({ l, d: Math.hypot(l.x - b.x, l.z - b.z) })).filter((o) => o.d < 90).sort((p, q) => p.d - q.d);
    sunbathers.forEach((s, i) => {
      s.visible = !!near[i];
      if (near[i]) s.position.set(near[i].l.x, world.heightAt(near[i].l.x, near[i].l.z) + 0.52, near[i].l.z + 0.82);
    });
  }

  // фальшивые тени: все круги одним draw call
  const shadows = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.42, 12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }),
    POOL);
  shadows.frustumCulled = false;
  shadows.count = 0;
  scene.add(shadows);
  const mtx = new THREE.Matrix4();

  // ---------- сигнал ----------
  function honk() {
    if (document.getElementById('ui').hidden) return;
    horn = true;
    const ctx = audio && audio.ctx;
    if (!ctx || ctx.currentTime < hornT) return;
    const t = ctx.currentTime, g = ctx.createGain();
    hornT = t + 0.4;
    g.gain.setValueAtTime(0.12, t);
    g.gain.setTargetAtTime(0, t + 0.3, 0.03);
    g.connect(ctx.destination);
    for (const f of [400, 505]) {
      const o = ctx.createOscillator();
      o.type = 'square'; o.frequency.value = f;
      o.connect(g); o.start(t); o.stop(t + 0.45);
    }
  }
  const btn = document.createElement('button');
  btn.textContent = '📢';
  btn.id = 'hornBtn';
  btn.style.cssText = 'position:fixed;right:14px;top:38%;width:58px;height:58px;border-radius:50%;'
    + 'border:2px solid #fff8;background:#0006;font-size:26px;z-index:5;touch-action:none;pointer-events:auto';
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); honk(); });
  document.getElementById('ui').appendChild(btn);
  addEventListener('keydown', (e) => { if (e.code === 'KeyH' && !e.repeat) honk(); });

  // ---------- загрузка ----------
  async function load() {
    const loader = new GLTFLoader();
    const file = (k) => ASSETS_MANIFEST.find((a) => a.key === k);
    const open = (k) => loader.loadAsync(encodeURI(file(k).file));
    const city = [], beach = [];
    const gltf = await open('npc_pack');
    // только обычные люди: без полиции, кассира, банкира и скинов игрока
    for (const name of file('npc_pack').models) {
      const list = /Citizen/.test(name) ? city : /Beach/.test(name) ? beach : null;
      const src = list && gltf.scene.getObjectByName(name);
      if (src) list.push(makeTemplate(src, gltf.animations, name));
    }
    if (!city.length || !beach.length) return;
    for (let i = 0; i < 6; i++) {
      const s = instantiate(beach[i % beach.length]).root;
      s.rotation.x = -Math.PI / 2 + 0.18;          // лёжа, голова на спинке
      s.visible = false;
      scene.add(s); sunbathers.push(s);
    }
    for (let i = 0; i < POOL; i++) {
      const isBeach = i >= CITY;
      const t = isBeach ? beach[i % beach.length] : city[i % city.length];
      const n = instantiate(t);
      Object.assign(n, { beach: isBeach, x: 0, z: 0, yaw: 0, from: 0, to: 0, state: 'walk', t: 0, wait: 0,
        speed: 1.3, phase: rand(0, 6), acc: 0, cur: null, vx: 0, vz: 0, placed: false });
      scene.add(n.root);
      pool.push(n);
    }
  }
  load().catch((e) => console.warn('NPC: пак не загрузился', e));

  function play(n, a) {
    if (!a || n.cur === a) return;
    a.reset().fadeIn(0.25).play();
    if (n.cur) n.cur.fadeOut(0.25);
    n.cur = a;
  }

  // ---------- спавн: впереди игрока и по возможности вне видимости ----------
  const dir = new THREE.Vector3(), probe = new THREE.Vector3();
  function hidden(x, z) {
    probe.set(x, 1, z).project(camera);
    if (Math.abs(probe.x) > 1.1 || probe.z > 1) return true;
    return colliders.sightLimit(camera.position.x, camera.position.z, x, z) < 1;
  }

  function spawn(n, car, anywhere) {
    const b = car.body, speed = Math.hypot(b.vx, b.vz);
    if (speed > 2) dir.set(b.vx / speed, 0, b.vz / speed);
    else dir.set(Math.sin(b.heading), 0, Math.cos(b.heading));
    let best = null;
    for (let tries = 0, found = 0; tries < 500 && found < 12; tries++) {
      const from = (Math.random() * nodes.length) | 0;
      const l = pickOf(nodes[from].links);
      if (l.cross) continue;
      const a = nodes[from], c = nodes[l.to], k = Math.random();
      if (n.beach && a.z < 500) continue;      // пляжники только на набережной
      const x = a.x + (c.x - a.x) * k, z = a.z + (c.z - a.z) * k;
      const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
      if (d > SPAWN_MAX || d < (anywhere ? 9 : SPAWN_MIN)) continue;
      if (!anywhere && (dx * dir.x + dz * dir.z) / d < 0.25) continue;
      if (pool.some((o) => o !== n && o.placed && Math.hypot(o.x - x, o.z - z) < 4)) continue;
      found++;
      const spot = { x, z, from, to: l.to };
      if (anywhere || hidden(x, z)) { best = spot; break; }
      if (d > 75) best = spot;                 // запасной вариант: далеко, в тумане
    }
    if (!best) return;
    Object.assign(n, best, { state: 'walk', t: 0, wait: 0, speed: rand(1.1, 1.6), placed: true, look: false });
    n.yaw = Math.atan2(nodes[n.to].x - n.x, nodes[n.to].z - n.z);
    n.body.rotation.x = 0;
    if (n.mixer) { n.mixer.stopAllAction(); n.cur = null; play(n, n.acts.walk); n.mixer.update(rand(0, 1)); }
  }

  function nextNode(n) {
    const all = nodes[n.to].links;
    let opts = all.filter((l) => l.to !== n.from && (!l.cross || Math.random() < 0.3));
    if (!opts.length) opts = all;
    n.from = n.to;
    n.to = pickOf(opts).to;
    n.t = 0;
  }

  // выталкиваем из статичных коллайдеров + лёгкий обход вбок
  function avoid(n, dt) {
    const s = colliders.cell;
    const list = colliders.g.get(`${Math.floor(n.x / s)},${Math.floor(n.z / s)}`);
    if (!list) return;
    for (const o of list) {
      let dx, dz, min = R;
      if (o.t === 1) { dx = n.x - o.x; dz = n.z - o.z; min += o.r; }
      else {
        dx = n.x - Math.max(o.x - o.hx, Math.min(o.x + o.hx, n.x));
        dz = n.z - Math.max(o.z - o.hz, Math.min(o.z + o.hz, n.z));
      }
      const d = Math.hypot(dx, dz);
      if (d >= min || d < 1e-4) continue;
      const push = min - d;
      n.x += (dx / d) * push - (dz / d) * dt * 0.9;
      n.z += (dz / d) * push + (dx / d) * dt * 0.9;
    }
  }

  function collideCar(n, car) {
    const b = car.body, dx = n.x - b.x, dz = n.z - b.z;
    if (Math.abs(dx) > 12 || Math.abs(dz) > 12 || car.air) return;
    const fx = Math.sin(b.heading), fz = Math.cos(b.heading), size = car.visual.size;
    const along = dx * fx + dz * fz, side = dx * fz - dz * fx;
    const hl = size.z / 2 + R, hw = size.x / 2 + R;
    if (Math.abs(along) >= hl || Math.abs(side) >= hw) return;
    const speed = Math.hypot(b.vx, b.vz);
    const sgn = Math.sign(side) || 1;
    if (speed > 2.5) {                       // сбили: пешеход отлетает, машина почти не тормозит
      n.state = 'fall'; n.t = 0;
      const k = Math.min(speed, 16) * 0.55;
      n.vx = (b.vx / speed) * k + fz * sgn * 2;
      n.vz = (b.vz / speed) * k - fx * sgn * 2;
      n.yaw = Math.atan2(-n.vx, -n.vz);
      b.vx *= 0.93; b.vz *= 0.93; b.vf *= 0.93;
      play(n, n.acts.fall || n.acts.idle);
    } else {                                 // медленно: мягко отодвигаем вбок
      const push = hw - Math.abs(side);
      n.x += fz * sgn * push; n.z -= fx * sgn * push;
    }
  }

  function step(n, car, dt, honked) {
    const b = car.body;
    const cx = b.x - n.x, cz = b.z - n.z, dc = Math.hypot(cx, cz);
    let moving = false;
    if (n.state === 'fall') {
      n.t += dt;
      n.x += n.vx * dt; n.z += n.vz * dt;
      const drag = Math.exp(-3.5 * dt);
      n.vx *= drag; n.vz *= drag;
      avoid(n, 0);
      // 0–0.35 с падает, лежит, с 2.0 по 2.8 с встаёт
      const k = n.t < 0.35 ? n.t / 0.35 : n.t < 2 ? 1 : Math.max(0, 1 - (n.t - 2) / 0.8);
      n.body.rotation.x = -k * Math.PI / 2;
      n.body.position.y = k * 0.18;
      if (n.t > 2) play(n, n.acts.idle);
      if (n.t > 2.8) { n.state = 'walk'; n.wait = 1.2; n.t = 0; }
    } else {
      const near = !b.foot && dc < 6 && Math.hypot(b.vx, b.vz) < 4;
      if (near || (honked && dc < 20)) {
        n.wait = near ? Math.max(n.wait, 1) : 2.5;
        n.look = true;
      }
      if (n.wait > 0) {                      // стоит / осматривается
        n.wait -= dt;
        if (n.look) { n.yaw = turn(n.yaw, Math.atan2(cx, cz), dt * 5); play(n, n.acts.idle); }
        if (n.wait <= 0) n.look = false;
      } else {
        moving = true;
        const to = nodes[n.to];
        const dx = to.x - n.x, dz = to.z - n.z;
        n.yaw = turn(n.yaw, Math.atan2(dx, dz), dt * 5);   // плавный поворот на углах
        n.x += Math.sin(n.yaw) * n.speed * dt;
        n.z += Math.cos(n.yaw) * n.speed * dt;
        n.t += dt;
        avoid(n, dt);
        play(n, n.acts.walk);
        if (Math.hypot(dx, dz) < 1 || n.t > 35) {          // дошёл или застрял
          nextNode(n);
          if (Math.random() < 0.08) {
            n.wait = rand(2, 6);
            play(n, n.extra.length ? pickOf(n.extra) : n.acts.idle);
          }
        }
      }
      collideCar(n, car);
    }
    return { dc, moving };
  }

  function update(dt) {
    const car = getCar();
    const honked = horn;
    horn = false;
    if (!car || !pool.length) return;
    if ((sunT -= dt) <= 0) { sunT = 0.5; sunbathe(car.body); }
    const b = car.body, fx = Math.sin(b.heading), fz = Math.cos(b.heading);
    const visibleDist = scene.fog ? scene.fog.far : FAR;
    let budget = 3, count = 0;               // не больше 3 переносов за кадр
    for (const n of pool) {
      const dx = n.x - b.x, dz = n.z - b.z, d = Math.hypot(dx, dz);
      const behind = d > 60 && dx * fx + dz * fz < -0.3 * d;
      if (n.beach && b.z < 420) { n.placed = false; n.root.visible = false; continue; }
      if ((!n.placed || d > FAR || (behind && hidden(n.x, n.z))) && budget > 0) {
        budget--;
        const jumped = !n.placed || d > 200;   // старт или телепорт игрока
        n.placed = false;
        spawn(n, car, jumped);
      }
      if (!n.placed) { n.root.visible = false; continue; }
      const { dc, moving } = step(n, car, dt, honked);
      const y = world.heightAt(n.x, n.z);
      n.root.visible = dc < visibleDist;
      if (!n.root.visible) continue;
      n.root.position.set(n.x, y, n.z);
      n.root.rotation.y = n.yaw;

      if (n.mixer) {                          // дальние анимируются реже
        n.acc += dt;
        if (dc < 22 || n.acc > 0.09) {
          if (n.acts.walk) n.acts.walk.timeScale = n.speed / 1.35;
          n.mixer.update(n.acc);
          n.acc = 0;
        }
        if (n.state !== 'fall') n.body.position.y = 0;
      } else if (n.state !== 'fall') {        // скины без анимаций: процедурный шаг
        if (moving) n.phase += dt * n.speed * 4.5;
        const s = moving ? Math.sin(n.phase) : 0;
        n.limbs.forEach(({ o, x }, i) => { o.rotation.x = x + s * (i === 0 || i === 3 ? 0.55 : -0.55); });
        n.body.position.y = Math.abs(s) * 0.05;
      }
      mtx.makeTranslation(n.x, y + 0.02, n.z);
      shadows.setMatrixAt(count++, mtx);
    }
    shadows.count = count;
    shadows.instanceMatrix.needsUpdate = true;
  }

  return { update, pool, waypoints: nodes };
}
