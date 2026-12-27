import * as THREE from 'three';
import { CONFIG } from './config.js';
import { collectBody, paintCar, FINISH } from './paint.js';

import { garage as own } from './garage.js';

const PAINTS = [null, '#f5f7fa', '#0b0b0d', '#c4101c', '#1553c9', '#ffb300', '#127a46', '#6a1fb0', '#8b9199'];
const RIMS = [null, '#111111', '#e8e8e8', '#c9a227', '#b3121b'];
const TINTS = [['Заводская', 0], ['35%', 0.35], ['70%', 0.7], ['95%', 0.95]];
const CAMBER = [['0°', 0], ['-3°', 3], ['-6°', 6], ['-10°', 10]];
const PARTS = [['eng', 'Двигатель'], ['turbo', 'Турбо'], ['brk', 'Тормоза'], ['drift', 'Дрифт']];
const DEF = { paint: null, finish: 0, tint: 0, rim: null, camber: 0, spoiler: 0, kit: 0, eng: 0, turbo: 0, brk: 0, drift: 0 };

let saved = {};
try { saved = JSON.parse(localStorage.getItem('jita_tune')) || {}; } catch (_) { saved = {}; }
const save = () => { try { localStorage.setItem('jita_tune', JSON.stringify(saved)); } catch (_) {} };
const tuneOf = (key) => (saved[key] = { ...DEF, ...saved[key] });

// ---------- стейджи: всегда считаются от заводских параметров ----------
function applyPhysics(car, t) {
  car.base = car.base || { ...car.P };
  const b = car.base, d = t.drift;
  Object.assign(car.P, b, {
    accel: b.accel * (1 + 0.12 * t.eng + 0.1 * t.turbo),
    maxSpeed: b.maxSpeed * (1 + 0.05 * t.eng + 0.04 * t.turbo),
    brakeDecel: b.brakeDecel * (1 + 0.18 * t.brk),
    handDecel: b.handDecel * (1 + 0.08 * t.brk),
  });
  if (d) Object.assign(car.P, {
    drift: true,
    driftAngle: (b.driftAngle || 0.42) + 0.07 * d,
    driftResponse: (b.driftResponse || 3.4) + 0.5 * d,
    driftGrip: (b.driftGrip || 0.9) + 0.03 * d,
    driftDrag: (b.driftDrag || 0.12) * (1 - 0.15 * d),
    kickTime: (b.kickTime || 1.1) * (1 - 0.15 * d),
  });
}

// ---------- внешний вид: материалы клонируются, чтобы не менять другие машины ----------
function prepare(visual) {
  if (visual.tune) return visual.tune;
  const body = collectBody(visual, CONFIG.cars[visual.key] || {});
  const groups = { body, glass: new Map(), rim: new Map() }, painted = new Set(body.values());
  visual.holder.traverse((m) => {
    if (!m.isMesh) return;
    const list = [].concat(m.material).map((src) => {
      if (painted.has(src)) return src;
      const name = `${src.name} ${m.name}`;
      let g = null;
      if (visual.wheelObjs.has(m)) { if (/rim|alloy/i.test(name)) g = 'rim'; }
      else if (/glass|window|windshield/i.test(name) && !/lamp|light/i.test(name)) g = 'glass';
      if (!g) return src;
      if (!groups[g].has(src)) {
        const c = src.clone();
        c.userData = { color: c.color.clone(), opacity: c.opacity, transparent: c.transparent };
        groups[g].set(src, c);
      }
      return groups[g].get(src);
    });
    m.material = Array.isArray(m.material) ? list : list[0];
  });

  const { size, tilt, holder } = visual;
  const mat = new THREE.MeshStandardMaterial({ color: 0x101114, metalness: 0.4, roughness: 0.4 });
  const box = (g, w, h, l, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    m.position.set(x, y, z); g.add(m);
  };
  holder.updateWorldMatrix(true, true);
  const ray = new THREE.Raycaster();
  const rz = -size.z * 0.43;
  const world = visual.root.matrixWorld;
  const origin = new THREE.Vector3(0, 10, rz).applyMatrix4(world);
  ray.set(origin, new THREE.Vector3(0, -1, 0));
  const hit = ray.intersectObject(holder, true)[0];
  const deck = hit ? hit.point.y - visual.root.position.y : size.y * 0.65;
  const spoiler = new THREE.Group(), kit = new THREE.Group();
  box(spoiler, size.x * 0.82, 0.05, 0.3, 0, deck + 0.28, rz);
  for (const s of [-1, 1]) {
    box(spoiler, 0.07, 0.28, 0.12, s * size.x * 0.28, deck + 0.13, rz);
    box(kit, 0.1, 0.12, size.z * 0.48, s * size.x * 0.44, 0.26, 0);
  }
  box(kit, size.x * 0.84, 0.07, 0.3, 0, 0.22, size.z * 0.48);
  tilt.add(spoiler, kit);
  return (visual.tune = { ...groups, spoiler, kit });
}

export function applyTuning(car) {
  const t = tuneOf(car.key), v = car.visual, p = prepare(v);
  const tint = (map, hex) => map.forEach((m) => { if (m.color) m.color.copy(hex ? new THREE.Color(hex) : m.userData.color); });
  paintCar(p.body, t.paint, t.finish);
  tint(p.rim, t.rim);
  p.glass.forEach((m) => {
    const o = m.userData;
    m.color.copy(o.color).multiplyScalar(1 - t.tint);
    m.opacity = o.opacity + (1 - o.opacity) * t.tint;
    m.transparent = o.transparent || m.opacity < 1;
  });
  for (const w of v.wheels) {
    w.steer.rotation.order = 'YZX';
    w.steer.rotation.z = Math.sign(w.steer.position.x) * THREE.MathUtils.degToRad(t.camber);
  }
  p.spoiler.visible = !!t.spoiler;
  p.kit.visible = !!t.kit;
  applyPhysics(car, t);
}

// ---------- триггер-квадрат ----------
function makeMarkers(scene, spots) {
  const geo = new THREE.RingGeometry(1.75, 2, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0x21e6ff, fog: false });
  return spots.map((s) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(s.mx, 0.2, s.mz);
    scene.add(m);
    return m;
  });
}

// Интерьер гаража стоит далеко от города и виден только в меню.
const GARAGE = { x: 3000, y: 200, z: 3000 };
const garageFloor = () => GARAGE.y + 0.2;

// Яркость без лишних ламп: материалы чуть светятся сами. Плюс передняя стена с воротами (в модели её нет).
function prepareGarage(garage) {
  const mats = {};
  garage.traverse((m) => {
    if (!m.isMesh) return;
    const mat = (m.material = m.material.clone());
    mats[mat.name] = mat;
    if (mat.name === 'lamp') return;
    mat.metalness = Math.min(mat.metalness, 0.2);
    mat.emissive.copy(mat.color).multiplyScalar(0.9);
    m.receiveShadow = true;
  });
  const box = (name, w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats[name] || mats.wall);
    m.position.set(x, y, z);
    garage.add(m);
  };
  box('wall', 20.48, 6.8, 0.24, 0, 3.6, 12.12);
  box('trim', 20, 1.6, 0.04, 0, 1, 11.98);
  box('dark', 8.6, 4.8, 0.04, 0, 2.6, 11.95);                                  // проём ворот
  for (let y = 0.5; y < 4.8; y += 0.5) box('steel', 8, 0.44, 0.06, 0, y, 11.92);   // секции ворот
  for (const x of [-4.45, 4.45]) box('yellow', 0.3, 4.9, 0.1, x, 2.65, 11.9);
}

// ---------- СТО: вход, три вкладки, облёт камеры ----------
export function createSto({ scene, camera, world, assets, getCar, selectCar, onOpen, onClose }) {
  const spots = world.map.pois.filter((p) => p.type === 'sto');
  if (!spots.length) spots.push({ mx: 0, mz: -20, heading: 0 });
  const markers = makeMarkers(scene, spots);
  const garage = assets.spawn('garage');
  garage.position.set(GARAGE.x, GARAGE.y, GARAGE.z);
  prepareGarage(garage);
  garage.visible = false;
  scene.add(garage);
  const $ = (id) => document.getElementById(id);
  const panel = $('sto'), body = $('stoBody'), enter = $('stoEnter');
  let near = null, spot = null, tab = 'cars', angle = 0.8, pitch = 0.22, dist = 7.5, full = false;

  const el = (tag, cls, text, parent) => {
    const e = document.createElement(tag);
    e.className = cls; e.textContent = text; parent.appendChild(e);
    return e;
  };
  const row = (title, items, current, pick) => {
    el('h3', '', title, body);
    const line = el('div', 'chips', '', body);
    for (const [label, value, color] of items) {
      const b = el('button', value === current ? 'sel' : '', label, line);
      if (color) b.style.background = color;
      b.addEventListener('click', () => pick(value));
    }
  };

  function render() {
    const car = getCar(), t = tuneOf(car.key), scroll = body.scrollTop;
    const set = (patch) => {
      for (const [k, v] of Object.entries(patch)) {
        if (!own.unlock(car.key, k, v, PARTS.some(([p]) => p === k) ? 4000 * v : 1500)) { alert('Не хватает денег'); break; }
        t[k] = v;
      }
      save(); applyTuning(car); render();
    };
    body.textContent = '';
    el('p', '', own.dev ? 'DEV: всё открыто и бесплатно' : `Баланс: ${own.money.toLocaleString('ru')} $ · деталь от 1500 $, стейдж 4000 $ за уровень`, body);
    for (const b of panel.querySelectorAll('[data-tab]')) b.classList.toggle('sel', b.dataset.tab === tab);
    if (tab === 'cars') {
      for (const [key, c] of Object.entries(CONFIG.cars)) {
        if (!own.has(key)) continue;
        const P = { ...CONFIG.physics, ...c.phys };
        const b = el('button', `car${key === car.key ? ' sel' : ''}`, c.name, body);
        el('small', '', `${c.info} · ${Math.round(P.maxSpeed * 3.6)} км/ч · разгон ${P.accel} · тормоза ${P.brakeDecel} · ${P.mass} кг`, b);
        b.addEventListener('click', () => { selectCar(key, pose()); render(); });
      }
    } else if (tab === 'look') {
      const p = prepare(car.visual);
      const colors = (list) => list.map((c) => [c ? '\u00a0' : 'Завод', c, c]);
      if (p.body.size) {
        row('Кузов', colors(PAINTS), t.paint, (v) => set({ paint: v }));
        row('Покрытие', FINISH, t.finish, (v) => set({ finish: v }));
      }
      if (p.glass.size) row('Тонировка', TINTS, t.tint, (v) => set({ tint: v }));
      if (p.rim.size) row('Диски', colors(RIMS), t.rim, (v) => set({ rim: v }));
      if (car.visual.wheels.length) row('Развал', CAMBER, t.camber, (v) => set({ camber: v }));
      row('Спойлер', [['Нет', 0], ['Крыло', 1]], t.spoiler, (v) => set({ spoiler: v }));
      row('Обвес', [['Нет', 0], ['Сплиттер и пороги', 1]], t.kit, (v) => set({ kit: v }));
    } else {
      const P = car.P;
      el('p', '', `${Math.round(P.maxSpeed * 3.6)} км/ч · разгон ${P.accel.toFixed(1)} · тормоза ${P.brakeDecel.toFixed(1)} · дрифт ${P.drift ? 'есть' : 'нет'}`, body);
      const all = PARTS.every(([k]) => t[k] === t.eng) ? t.eng : -1;
      const levels = [['Сток', 0], ['Stage 1', 1], ['Stage 2', 2], ['Stage 3', 3]];
      row('Всё сразу', levels, all, (v) => set({ eng: v, turbo: v, brk: v, drift: v }));
      for (const [k, name] of PARTS) row(name, levels, t[k], (v) => set({ [k]: v }));
    }
    body.scrollTop = scroll;
  }

  // машина встаёт на поворотный круг внутри гаража
  const pose = () => ({ x: GARAGE.x, z: GARAGE.z + 5, heading: 0, heightAt: garageFloor });
  const frame = () => {
    if (full) camera.clearViewOffset();
    else camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.22, innerWidth, innerHeight);
  };

  // кнопка «Обзор»: прячет меню, камера на весь экран
  const eye = el('button', '', '👁 Обзор', panel);
  eye.style.cssText = 'position:absolute;left:10px;top:calc(10px + env(safe-area-inset-top));height:44px;padding:0 16px;border:0;border-radius:12px;background:rgba(8,10,14,.85);color:#fff;font:700 15px system-ui';
  const setFull = (on) => {
    full = on;
    $('stoPanel').style.display = on ? 'none' : '';
    eye.textContent = on ? '☰ Меню' : '👁 Обзор';
    if (spot) frame();
  };
  eye.addEventListener('click', () => setFull(!full));
  function open() {
    if (!near || spot) return;
    spot = near; tab = 'cars';
    const car = getCar();
    const p = pose();
    car.setPose(p.x, p.z, p.heading, p.heightAt);
    garage.visible = true;
    angle = 0.8; pitch = 0.22; dist = Math.max(7.5, car.visual.size.z * 1.45);
    setFull(false);
    onOpen();
    panel.hidden = false; $('ui').hidden = true;
    frame(); render();
  }
  function close() {
    if (!spot) return;
    getCar().setPose(spot.mx, spot.mz, spot.heading, world.heightAt);   // обратно во двор, носом к выезду
    garage.visible = false;
    spot = null;
    panel.hidden = true; $('ui').hidden = false;
    camera.clearViewOffset();
    onClose();
  }
  enter.addEventListener('click', open);
  $('stoExit').addEventListener('click', close);
  for (const b of panel.querySelectorAll('[data-tab]')) {
    b.addEventListener('click', () => { tab = b.dataset.tab; body.scrollTop = 0; render(); });
  }
  const orbit = $('stoOrbit');
  // один палец — вращение, два пальца — приближение, колесо мыши тоже
  const fingers = new Map();
  const spread = () => { const [p, q] = [...fingers.values()]; return Math.hypot(p.x - q.x, p.y - q.y); };
  const clamp = THREE.MathUtils.clamp;
  const zoom = (k) => { dist = clamp(dist * k, 3, 14); };
  orbit.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); orbit.setPointerCapture(e.pointerId); });
  orbit.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p) return;
    const before = fingers.size === 2 ? spread() : 0;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (fingers.size === 1) { angle -= dx * 0.01; pitch = clamp(pitch + dy * 0.006, -0.05, 1.2); }
    else if (before) zoom(before / Math.max(1, spread()));
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) orbit.addEventListener(n, (e) => { fingers.delete(e.pointerId); });
  orbit.addEventListener('wheel', (e) => zoom(e.deltaY > 0 ? 1.1 : 0.9), { passive: true });
  addEventListener('resize', () => { if (spot) frame(); });

  return {
    get active() { return !!spot; },
    open, close,
    update(dt) {
      const car = getCar(), b = car.body;
      near = null;
      markers.forEach((m, i) => {
        const d = Math.hypot(b.x - spots[i].mx, b.z - spots[i].mz);
        m.visible = !spot && d < 160;
        if (Math.abs(b.x - spots[i].mx) < 1.6 && Math.abs(b.z - spots[i].mz) < 1.6) near = spots[i];
      });
      enter.hidden = !near;
      if (!spot) return;
      // луч от машины к камере укорачивается у стен, пола и верха гаража
      const ty = car.y + 0.7;
      const dir = [Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), Math.cos(angle) * Math.cos(pitch)];
      const from = [b.x - GARAGE.x, ty - GARAGE.y, b.z - GARAGE.z];
      const min = [-9.3, 0.5, -11.4], max = [9.3, 6.7, 11.5];
      let d = dist;
      dir.forEach((v, k) => { if (Math.abs(v) > 1e-4) d = Math.min(d, ((v > 0 ? max[k] : min[k]) - from[k]) / v); });
      camera.position.set(b.x + dir[0] * d, ty + dir[1] * d, b.z + dir[2] * d);
      camera.lookAt(b.x, car.y + 0.7, b.z);
      car.visual.update(dt, b, car.y);
    },
  };
}