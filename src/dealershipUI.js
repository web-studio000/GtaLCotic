// Автосалон + общая "сцена интерьера" (createStage), которую использует и магазин одежды.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSETS_MANIFEST } from './assets_manifest.js';
import { CONFIG } from './config.js';
import { createCarVisual } from './car-visual.js';
import { collectBody, paintCar } from './paint.js';
import { economy, usd } from './playerEconomy.js';

const CSS = `.sh{position:fixed;inset:0;z-index:20;font:14px system-ui;color:#fff;touch-action:none}
.sh[hidden],.act[hidden],.tmr[hidden]{display:none}
.sh aside{position:absolute;right:0;top:0;bottom:0;width:min(320px,44vw);box-sizing:border-box;padding:10px;display:flex;flex-direction:column;gap:8px;background:rgba(15,18,24,.86);border-left:1px solid rgba(255,255,255,.12);animation:shin .3s ease-out}
@keyframes shin{from{transform:translateX(100%);opacity:0}}
.sh .list{flex:1;min-height:60px;overflow:auto;touch-action:pan-y}
.sh button,.act{font:600 13px system-ui;color:#fff;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:10px;transition:transform .1s}
.sh button:active{transform:scale(.95)}.sh button.sel{border-color:#4fd1ff}
.sh .item{display:flex;justify-content:space-between;width:100%;margin-bottom:6px;text-align:left;gap:8px}
.sh .row{display:flex;gap:6px;flex-wrap:wrap}.sh .row>button{flex:1}
.sh .dot{flex:0 0 26px!important;height:26px;border-radius:50%;padding:0}
.sh .bar{display:grid;grid-template-columns:90px 1fr;align-items:center;font-size:11px}
.sh .bar i{height:5px;border-radius:3px;background:#4fd1ff}
.sh .go{background:#178a5a}
.act{position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:6;background:rgba(15,18,24,.86);padding:14px 22px}
.tmr{position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:6;background:rgba(15,18,24,.86);color:#fff;padding:8px 16px;border-radius:10px;font:700 16px system-ui}`;

export const el = (tag, cls, text, parent) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};
export const loadModel = (() => {
  const loader = new GLTFLoader(), cache = new Map();
  return (key) => {
    if (!cache.has(key)) cache.set(key, loader.loadAsync(encodeURI(ASSETS_MANIFEST.find((a) => a.key === key).file)));
    return cache.get(key);
  };
})();

/** Интерьер, орбита пальцем с инерцией, маркер у входа и боковая панель. */
export function createStage({ renderer, scene, world, getPos, placeKey, interior, label, radius, eye, lookY, onOpen }) {
  if (!document.getElementById('shcss')) el('style', '', CSS, document.head).id = 'shcss';
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x0f1218);
  room.add(new THREE.HemisphereLight(0xffffff, 0x445066, 2.2));
  const lamp = new THREE.DirectionalLight(0xffffff, 1.4);
  lamp.position.set(3, 6, 4); room.add(lamp);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 60);
  const spot = new THREE.Vector3();

  const p = world.map.places[placeKey];
  const door = p && { x: p.x + Math.sin(p.rot) * p.off, z: p.z + Math.cos(p.rot) * p.off, rot: p.rot };
  let marker = null;
  if (door) {
    marker = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.2, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x4fd1ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    marker.position.set(door.x, world.heightAt(door.x, door.z) + 0.6, door.z);
    scene.add(marker);
  }

  const act = el('button', 'act', label, document.body);
  const root = el('div', 'sh', '', document.body);
  const panel = el('aside', '', '', root);
  act.hidden = root.hidden = true;

  let yaw = 0.7, vel = 0, drag = null, loaded = false, t = 0;
  root.addEventListener('pointerdown', (e) => {
    if (panel.contains(e.target)) return;
    drag = e.clientX; vel = 0; root.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', (e) => {
    if (drag === null) return;
    const d = (drag - e.clientX) * 0.008;
    drag = e.clientX; yaw += d; vel = d * 60;
  });
  for (const n of ['pointerup', 'pointercancel']) root.addEventListener(n, () => { drag = null; });

  const stage = {
    room, panel, door, spot, active: false,
    open() {
      stage.active = true; root.hidden = false; act.hidden = true;
      document.getElementById('ui').hidden = true;
      if (!loaded) {
        loaded = true;
        loadModel(interior).then((g) => {
          room.add(g.scene);
          const s = g.scene.getObjectByName('SkinSpawn');
          if (s) { s.getWorldPosition(spot); onOpen(); }
        }).catch((e) => console.warn('интерьер', interior, e));
      }
      onOpen();
    },
    close() { stage.active = false; root.hidden = true; document.getElementById('ui').hidden = false; },
    update(dt, paused) {
      const pos = getPos();
      t += dt;
      if (marker) marker.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
      act.hidden = !(door && !paused && Math.hypot(pos.x - door.x, pos.z - door.z) < 9);
    },
    render(dt) {
      if (drag === null) { yaw += vel * dt; vel *= Math.exp(-3 * dt); }
      const c = renderer.domElement, w = c.clientWidth, h = c.clientHeight;
      camera.aspect = w / h;
      camera.setViewOffset(w, h, panel.offsetWidth / 2, 0, w, h);   // модель левее панели
      camera.position.set(spot.x + Math.sin(yaw) * radius, spot.y + eye, spot.z + Math.cos(yaw) * radius);
      camera.lookAt(spot.x, spot.y + lookY, spot.z);
      renderer.render(room, camera);
    },
    onEnter(fn) { act.addEventListener('click', fn); },
  };
  return stage;
}

const PRICES = { car_raptor: 68000, car_m6: 74000, car_porsche: 96000, car_m4: 89000, car_aston: 195000 };
const price = (id) => PRICES[id] || Math.round((CONFIG.cars[id].phys.maxSpeed * CONFIG.cars[id].phys.accel * 90) / 500) * 500;
const PAINTS = ['#f2f4f7', '#14161a', '#8d949d', '#b3121f', '#0f4c9c', '#0f6b45', '#e8a300', '#5b2a86'];

export function createDealershipUI(ctx) {
  const { assets, log, getKey, selectCar, getCar } = ctx;
  const ids = Object.keys(CONFIG.cars).filter((k) => !/police|ambulance|scania/.test(k));
  let id = ids[0], shown = null, drive = null;
  const timer = el('div', 'tmr', '', document.body);
  timer.hidden = true;
  const stage = createStage({ ...ctx, placeKey: 'b_salon', interior: 'int_salon', label: '🚗 Войти в автосалон',
    radius: 6.6, eye: 2, lookY: 0.7, onOpen: () => show(id) });
  const podium = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.1, 0.2, 40),
    new THREE.MeshStandardMaterial({ color: 0x232833, metalness: 0.5, roughness: 0.35 }));
  podium.position.y = 0.1;
  stage.room.add(podium);

  const ui = stage.panel;
  const money = el('b', '', '', ui), list = el('div', 'list', '', ui), stats = el('div', '', '', ui);
  const dots = el('div', 'row', '', ui), btns = el('div', 'row', '', ui);
  const items = ids.map((k) => {
    const b = el('button', 'item', '', list);
    b.addEventListener('click', () => show(k));
    return b;
  });
  for (const hex of PAINTS) {
    const d = el('button', 'dot', '', dots);
    d.style.background = hex;
    d.addEventListener('click', () => {
      if (!shown) return;
      paintCar(shown.body, hex); shown.hex = hex;
      if (economy.owns('cars', id)) economy.setPaint(id, hex);
    });
  }
  const test = el('button', '', 'Тест-драйв (2 мин)', btns), buy = el('button', 'go', '', btns);
  el('button', '', 'Выйти', btns).addEventListener('click', () => stage.close());

  function refresh(note) {
    money.textContent = note || `Баланс: ${usd(economy.money)}`;
    ids.forEach((k, i) => {
      items[i].textContent = `${CONFIG.cars[k].name} · ${usd(price(k))} · ${economy.owns('cars', k) ? 'Куплено' : 'В наличии'}`;
      items[i].classList.toggle('sel', k === id);
    });
    buy.textContent = economy.owns('cars', id) ? 'На парковку' : 'Купить';
  }

  function show(k) {
    id = k;
    if (shown) stage.room.remove(shown.visual.root);   // GPU-ресурсы общие с городом, не освобождаем
    const visual = createCarVisual(assets, k, log);
    visual.root.position.y = 0.2;
    stage.room.add(visual.root);
    const body = collectBody(visual, CONFIG.cars[k]), hex = economy.paint(k);
    if (hex) paintCar(body, hex);
    shown = { visual, body, hex };
    const P = { ...CONFIG.physics, ...CONFIG.cars[k].phys };
    stats.textContent = '';
    for (const [name, v] of [['Скорость', P.maxSpeed / 80], ['Разгон', P.accel / 9], ['Управляемость', P.latAccel / 16], ['Тормоза', P.brakeDecel / 22]]) {
      const r = el('div', 'bar', '', stats);
      el('span', '', name, r);
      el('i', '', '', r).style.width = `${Math.min(100, v * 100)}%`;
    }
    refresh();
  }

  // парковка рядом со входом
  const parking = () => {
    const d = stage.door;
    return { x: d.x + Math.cos(d.rot) * 7, z: d.z - Math.sin(d.rot) * 7, heading: d.rot + Math.PI / 2 };
  };
  buy.addEventListener('click', () => {
    if (!economy.buy('cars', id, price(id))) return refresh('Не хватает денег');
    if (shown.hex) economy.setPaint(id, shown.hex);
    stage.close();
    selectCar(id, parking());
  });
  test.addEventListener('click', () => {
    const b = getCar().body;
    drive = { left: 120, key: getKey(), pose: { x: b.x, z: b.z, heading: b.heading } };
    stage.close();
    selectCar(id, parking());
    if (shown.hex) paintCar(collectBody(getCar().visual, CONFIG.cars[id]), shown.hex);
  });
  stage.onEnter(() => { if (!drive) stage.open(); });

  const base = stage.update;
  stage.update = (dt, paused) => {
    base(dt, paused || !!drive);
    timer.hidden = !drive || paused;
    if (!drive || paused) return;
    drive.left -= dt;
    const s = Math.max(0, Math.ceil(drive.left));
    timer.textContent = `Тест-драйв ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (drive.left <= 0) { selectCar(drive.key, drive.pose); drive = null; timer.hidden = true; }
  };
  return stage;
}
