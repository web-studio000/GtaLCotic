// Автосалон и Dev-панель (единый стиль, без blur).
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { garage, REGISTRY } from './garage.js';

const CSS = `.p{position:fixed;z-index:6;background:rgba(8,10,14,.95);border:1px solid #2a3140;border-radius:16px;padding:10px;overflow:auto;touch-action:pan-y;font:600 13px system-ui}
.p button,.p select,.p input,.hb{border:2px solid rgba(255,255,255,.2);background:#1a202b;color:#fff;border-radius:12px;min-height:42px;font:600 13px system-ui;padding:6px 10px;box-sizing:border-box}
.p button.sel{border-color:#21e6ff}.p .g{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0}.p .w{width:100%;margin-bottom:6px;text-align:left}
.p small{display:block;color:#9fb3cc}.hb{position:fixed;z-index:3;left:8px;pointer-events:auto}
#salon{inset:calc(8px + env(safe-area-inset-top)) 8px 8px}#dev{left:8px;top:calc(80px + env(safe-area-inset-top));width:250px;max-height:55vh}
#view{left:8px;right:8px;bottom:8px;max-height:36vh}`;

const el = (tag, parent, text = '', cls = '') => {
  const e = document.createElement(tag);
  e.textContent = text; e.className = cls; parent.appendChild(e); return e;
};
const btn = (parent, text, fn, cls) => { const b = el('button', parent, text, cls); b.onclick = fn; return b; };
const money = () => (garage.dev ? '∞ (DEV)' : `${garage.money.toLocaleString('ru')} $`);

export function createUi({ scene, world, assets, renderer, getCar, selectCar, teleport, onPause }) {
  el('style', document.head, CSS);
  const ui = document.getElementById('ui');
  const panel = (id) => { const d = el('div', document.body, '', 'p'); d.id = id; d.hidden = true; return d; };
  const salon = panel('salon'), dev = panel('dev'), view = panel('view');
  const here = () => { const c = getCar(); return { x: c.body.x, z: c.body.z, heading: c.body.heading }; };

  // ---------- точка автосалона (временная площадка) ----------
  const spot = { x: 440, z: 2, heading: Math.PI / 2 };   // старт тест-драйва у автосалона
  const mat = new THREE.MeshBasicMaterial({ color: 0xffc233 });
  const pad = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 24).rotateX(-Math.PI / 2), mat);
  pad.position.set(spot.x, 0.22, spot.z);
  const flag = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), mat);
  flag.position.set(spot.x, 4, spot.z);
  const enter = el('button', ui, '🚘 Автосалон', 'hb');
  enter.style.cssText = 'left:50%;transform:translateX(-50%);top:40%;border-color:#ffc233';
  enter.hidden = true;

  function renderSalon(msg = '') {
    const scroll = salon.scrollTop;
    salon.textContent = '';
    btn(salon, '✕ Закрыть', () => { salon.hidden = true; ui.hidden = false; onPause(); }, 'w');
    el('p', salon, `Баланс: ${money()} ${msg}`);
    for (const c of Object.values(REGISTRY).filter((c) => !c.special)) {
      const own = garage.has(c.id);
      const b = btn(salon, c.name, () => {
        if (own) { selectCar(c.id, here()); renderSalon(); }
        else renderSalon(garage.buy(c.id) ? '· куплено, машина в гараже' : '· не хватает денег');
      }, `w${getCar().key === c.id ? ' sel' : ''}`);
      el('small', b, own ? (getCar().key === c.id ? 'Вы на ней' : 'Куплена · нажмите, чтобы сесть') : `Купить за ${c.price.toLocaleString('ru')} $`);
    }
    salon.scrollTop = scroll;
  }
  enter.onclick = () => { salon.hidden = false; ui.hidden = true; onPause(); renderSalon(); };

  // ---------- Dev-панель ----------
  const toggle = el('button', ui, '', 'hb');
  toggle.style.top = 'calc(32px + env(safe-area-inset-top))';
  const places = () => {
    const sto = world.map.pois.find((p) => p.type === 'sto');
    const at = (key) => {
      const p = world.map.places[key];
      return p && { x: p.x + Math.sin(p.rot) * p.off, z: p.z + Math.cos(p.rot) * p.off, heading: p.rot };
    };
    return [['СТО', sto && { x: sto.mx, z: sto.mz, heading: sto.heading }], ['Автосалон', spot],
      ['Склад', at('b_warehouse')], ['Полиция', at('b_police')], ['Центр', { x: 0, z: -40, heading: 0 }]];
  };
  let coords;
  function renderDev() {
    dev.textContent = '';
    btn(dev, garage.dev ? 'DEV_MODE: вкл' : 'DEV_MODE: выкл', () => {
      garage.dev = !garage.dev;
      if (!garage.has(getCar().key)) selectCar(garage.current, here());
      renderDev();
    }, `w${garage.dev ? ' sel' : ''}`);
    coords = null;
    if (!garage.dev) return;
    coords = btn(dev, '', () => {
      const t = coords.dataset.v;
      const fail = () => prompt('Скопируйте координаты', t);
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => { coords.textContent = 'Скопировано: ' + t; }, fail);
      else fail();
    }, 'w');
    const g = el('div', dev, '', 'g');
    for (const [name, p] of places()) if (p) btn(g, '📍 ' + name, () => { dev.hidden = true; teleport(p); });
    btn(g, '💰 +1 000 000', () => garage.add(1000000));
    btn(g, '🔧 Починить', () => teleport(here()));
    btn(g, '🔄 На колёса', () => teleport(here()));
    btn(g, '📦 Модели', openViewer);
    const sel = el('select', dev, '', 'w');
    for (const c of Object.values(REGISTRY)) el('option', sel, c.name).value = c.id;
    sel.value = getCar().key;
    sel.onchange = () => selectCar(sel.value, here());
  }
  toggle.onclick = () => { dev.hidden = !dev.hidden; renderDev(); };

  // ---------- просмотр моделей ----------
  const vs = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.05, 5000);
  vs.background = new THREE.Color(0x2a303c);
  vs.add(new THREE.HemisphereLight(0xffffff, 0x555566, 3), new THREE.GridHelper(20, 20));
  let model = null, box = null, info, turn = 0, own = false;
  const drop = () => {
    if (model) vs.remove(model, box);
    if (own) model.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); m.dispose(); } } });
    if (box) box.geometry.dispose();
    model = box = null; own = false;
  };
  function show(obj, name, isOwn) {
    drop(); model = obj; own = isOwn; vs.add(obj);
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj), s = b.getSize(new THREE.Vector3());
    box = new THREE.Box3Helper(b, 0x21e6ff); vs.add(box);
    let tri = 0, mesh = 0;
    obj.traverse((o) => { if (o.isMesh) { mesh++; tri += (o.geometry.index || o.geometry.attributes.position).count / 3; } });
    info.textContent = `${name}: ${s.x.toFixed(2)} × ${s.y.toFixed(2)} × ${s.z.toFixed(2)} м, ${Math.round(tri)} треуг., ${mesh} мешей`;
    vs.userData = { c: b.getCenter(new THREE.Vector3()), r: Math.max(s.x, s.y, s.z, 0.5) };
  }
  function openViewer() {
    dev.hidden = true; view.hidden = false; ui.hidden = true; onPause();
    view.textContent = '';
    btn(view, '✕ Закрыть', () => { view.hidden = true; ui.hidden = false; drop(); onPause(); }, 'w');
    info = el('p', view, 'Выберите модель (размеры игровые, после подгонки)');
    const sel = el('select', view, '', 'w');
    el('option', sel, '— модель из проекта —').value = '';
    for (const [key, path] of Object.entries(CONFIG.files)) el('option', sel, path).value = key;
    sel.onchange = () => {
      if (!sel.value) return;
      if (assets.has(sel.value)) show(assets.spawn(sel.value), CONFIG.files[sel.value], false);
      else info.textContent = 'Эта модель не загрузилась, см. лог (тап по FPS)';
    };
    const file = el('input', view, '', 'w');
    file.type = 'file'; file.accept = '.glb';
    file.onchange = async () => {
      const f = file.files[0];
      if (!f) return;
      try { const g = await assets.loader.parseAsync(await f.arrayBuffer(), ''); if (!view.hidden) show(g.scene, f.name, true); }
      catch (e) { info.textContent = 'Не открылась: ' + e.message; }
    };
  }

  return {
    get paused() { return !salon.hidden || !view.hidden; },
    update(dt, hidden) {
      const c = getCar(), b = c.body;
      enter.hidden = true;                 // покупка теперь внутри автосалона
      flag.rotation.y += dt;
      toggle.textContent = garage.dev ? 'DEV ●' : 'DEV';
      if (hidden) dev.hidden = true;
      if (coords && !dev.hidden) {
        const t = `${b.x.toFixed(1)}, ${c.y.toFixed(1)}, ${b.z.toFixed(1)}`;
        if (coords.dataset.v !== t) { coords.dataset.v = t; coords.textContent = `XYZ: ${t} ⧉`; }
      }
    },
    // true — кадр занят просмотрщиком
    render(dt) {
      if (view.hidden) return false;
      const { c, r } = vs.userData.c ? vs.userData : { c: new THREE.Vector3(), r: 5 };
      turn += dt * 0.5;
      cam.aspect = innerWidth / innerHeight;
      cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.18, innerWidth, innerHeight);
      cam.position.set(c.x + Math.sin(turn) * r * 2.2, c.y + r, c.z + Math.cos(turn) * r * 2.2);
      cam.lookAt(c);
      renderer.render(vs, cam);
      return true;
    },
  };
}
