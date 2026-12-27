import * as THREE from 'three';
import { CONFIG } from './config.js';

const RX_GLASS = /glass|window|windshield|windscreen|lens|light|lamp|headl|taill|indicator|signal|reflector/i;
const RX_WHEELPART = /wheel|tire|tyre|rim|rubber|disc|brake|caliper|hub/i;
const RX_KEEP = /interior|seat|dash|plate|exhaust|grille|grill|chrome|logo|badge|wiper|trim/i;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const matsOf = (m) => (Array.isArray(m.material) ? m.material : [m.material]);

function isGlassLike(mat, mesh) {
  return mat.transparent || mat.opacity < 0.99 || mat.transmission > 0 ||
    RX_GLASS.test(mat.name || '') || RX_GLASS.test(mesh.name || '');
}

// ---------- заглушка-машина (если .glb не найден): тот же конвейер покраски/колёс ----------
function buildPlaceholderCar() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, name: 'body_paint' });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x223344, transparent: true, opacity: 0.6, name: 'glass' });
  const body = new THREE.Group(); body.name = 'car_body';
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.8, 4.85), bodyMat); hull.position.y = 0.75;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2.2), glassMat); cabin.position.set(0, 1.45, -0.2);
  body.add(hull, cabin); g.add(body);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, name: 'rubber' });
  const geo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 16).rotateZ(Math.PI / 2);
  for (const [n, x, z] of [['fl', 0.95, 1.5], ['fr', -0.95, 1.5], ['rl', 0.95, -1.5], ['rr', -0.95, -1.5]]) {
    const w = new THREE.Mesh(geo, tireMat); w.name = `wheel_${n}`; w.position.set(x, 0.34, z); g.add(w);
  }
  return g;
}

// ---------- нормализация: длина 4.85 м, pivot в (0,0,0) по низу, центр по XZ ----------
function normalize(holder, model, cfg, log, key) {
  model.rotation.y = cfg.yawFix || 0;
  holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(model);
  let size = box.getSize(new THREE.Vector3());
  if (size.x > size.z * 1.2) {                       // машина стоит боком — доворачиваем
    log.warn(`${key}: была боком, довернул на 90°. Если едет задом — прибавь Math.PI к yawFix`);
    model.rotation.y += Math.PI / 2;
    holder.updateMatrixWorld(true);
    size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  }
  model.scale.multiplyScalar((cfg.length || CONFIG.car.length) / Math.max(size.z, 0.001));
  holder.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(model, true);   // по вершинам: колёса точно на земле
  const c = box.getCenter(new THREE.Vector3());
  model.position.x -= c.x; model.position.z -= c.z; model.position.y -= box.min.y;
  holder.updateMatrixWorld(true);
}

// ---------- колёса, не выделенные в узлы: режем меши на связные куски и собираем из них колёса ----------
// Шаг 1: находим шины (круглые куски у земли по бокам). Шаг 2: всё соосное внутри шины (диски, колпаки)
// крутится вместе с ней, а смещённые от оси мелкие детали (суппорты) только поворачиваются с рулём.
function splitWheels(holder) {
  const parts = { fl: [], fr: [], rl: [], rr: [] }, hold = { fl: [], fr: [], rl: [], rr: [] };
  const meshes = [], cut = [];
  holder.updateMatrixWorld(true);
  holder.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const v = new THREE.Vector3();
  for (const mesh of meshes) {
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const pos = geo.attributes.position, parent = [], ids = new Map(), vid = [];
    const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
    for (let i = 0; i < pos.count; i++) {              // склеиваем вершины с одинаковыми координатами
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const k = `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
      if (!ids.has(k)) { ids.set(k, parent.length); parent.push(parent.length); }
      vid.push(ids.get(k));
    }
    for (let i = 0; i < pos.count; i += 3) {
      const r = find(vid[i]);
      parent[find(vid[i + 1])] = r; parent[find(vid[i + 2])] = r;
    }
    const groups = new Map();
    for (let i = 0; i < pos.count; i += 3) {
      const r = find(vid[i]);
      if (!groups.has(r)) groups.set(r, { verts: [], box: new THREE.Box3() });
      const g = groups.get(r);
      for (let j = i; j < i + 3; j++) {
        g.verts.push(j);
        g.box.expandByPoint(v.fromBufferAttribute(pos, j).applyMatrix4(mesh.matrixWorld));
      }
    }
    const list = [...groups.values()];
    for (const g of list) { g.size = g.box.getSize(new THREE.Vector3()); g.c = g.box.getCenter(new THREE.Vector3()); }
    cut.push({ mesh, geo, list });
  }
  const quad = (c) => `${c.z > 0 ? 'f' : 'r'}${c.x > 0 ? 'l' : 'r'}`;

  const tyres = {};                                    // самый большой «колёсный» кусок в каждой четверти
  for (const { list } of cut) for (const g of list) {
    const { size: s, c } = g;
    if (!(s.y > 0.5 && s.y < 1.0 && Math.abs(s.z / s.y - 1) < 0.15 && s.x < 0.5 && c.y < 0.6 && Math.abs(c.x) > 0.5)) continue;
    const k = quad(c);
    if (!tyres[k] || s.y > tyres[k].size.y) tyres[k] = g;
  }
  if (Object.keys(tyres).length < 4) return null;      // не смогли — модель остаётся как есть

  const target = (g) => {
    const k = quad(g.c), t = tyres[k];
    if (!t) return null;
    const R = t.size.y / 2;
    if (g.box.min.x < t.box.min.x - 0.1 || g.box.max.x > t.box.max.x + 0.1) return null;
    const dy = Math.max(Math.abs(g.box.min.y - t.c.y), Math.abs(g.box.max.y - t.c.y));
    const dz = Math.max(Math.abs(g.box.min.z - t.c.z), Math.abs(g.box.max.z - t.c.z));
    if (dy > R * 1.02 || dz > R * 1.02) return null;
    if (Math.hypot(g.c.y - t.c.y, g.c.z - t.c.z) < 0.06) return parts[k];
    return Math.hypot(dy, dz) < R * 0.8 ? hold[k] : null;
  };

  for (const { mesh, geo, list } of cut) {
    const rest = [], found = [];
    for (const g of list) {
      const to = target(g);
      if (to) found.push({ verts: g.verts, to }); else for (const i of g.verts) rest.push(i);
    }
    if (!found.length) continue;
    const subset = (idx) => {
      const out = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(geo.attributes)) {
        const arr = new Float32Array(idx.length * a.itemSize);
        idx.forEach((i, n) => { for (let k = 0; k < a.itemSize; k++) arr[n * a.itemSize + k] = a.getComponent(i, k); });
        out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
      }
      return out;
    };
    // куски одного меша с одним назначением объединяем в один меш — меньше вызовов отрисовки
    const byTarget = new Map();
    for (const f of found) {
      if (!byTarget.has(f.to)) byTarget.set(f.to, []);
      const acc = byTarget.get(f.to);
      for (const i of f.verts) acc.push(i);
    }
    for (const [to, idx] of byTarget) {
      const w = new THREE.Mesh(subset(idx), mesh.material);
      w.position.copy(mesh.position); w.quaternion.copy(mesh.quaternion); w.scale.copy(mesh.scale);
      mesh.parent.add(w);
      to.push(w);
    }
    if (rest.length) mesh.geometry = subset(rest); else mesh.removeFromParent();
  }
  holder.updateMatrixWorld(true);
  return { parts, hold };
}

// ---------- колёса: pivot в центр колеса, steer (руль) -> spin (вращение) ----------
function setupWheels(holder, log, key, split) {
  const parts = split ? split.parts : { fl: [], fr: [], rl: [], rr: [] };
  let named = split ? 4 : 0;
  holder.traverse((o) => {                             // доп. оси фуры: wheel_rl2, wheel_rr3…
    const m = /^wheel_([fr][lr]\d)$/.exec(o.name);
    if (m) parts[m[1]] = [];
  });
  if (!named) for (const k of Object.keys(parts)) {
    const n = holder.getObjectByName(`wheel_${k}`);
    if (!n) continue;
    parts[k] = [n]; named++;
    // детали того же колеса, лежащие отдельными узлами (wheel_fl_chrome, wheel_fl_brake)
    holder.traverse((o) => {
      if (!o.name.startsWith(`wheel_${k}_`)) return;
      for (let p = o.parent; p; p = p.parent) if (p === n) return;
      parts[k].push(o);
    });
  }
  if (named < 4) { // запасной поиск: узлы с wheel/tire/tyre, раскладываем по четвертям
    for (const k of Object.keys(parts)) parts[k] = [];
    const cands = [];
    const walk = (o) => {
      for (const c of o.children) {
        if (/wheel|tire|tyre/i.test(c.name)) cands.push(c); else walk(c);
      }
    };
    walk(holder);
    const tmp = new THREE.Vector3();
    for (const n of cands) {
      new THREE.Box3().setFromObject(n).getCenter(tmp);
      parts[`${tmp.z > 0 ? 'f' : 'r'}${tmp.x > 0 ? 'l' : 'r'}`].push(n);
    }
    log.warn(`${key}: колёса wheel_fl/fr/rl/rr не найдены — искал по именам wheel/tire (${cands.length} узлов)`);
  }

  const wheels = [], objs = new Set();
  for (const k of Object.keys(parts)) {
    const nodes = parts[k];
    if (!nodes.length) { log.warn(`${key}: колесо ${k} не найдено`); continue; }
    const box = new THREE.Box3();
    nodes.forEach((n) => box.expandByObject(n));
    const centre = box.getCenter(new THREE.Vector3());
    let radius = (box.max.y - box.min.y) / 2;
    if (radius < 0.15 || radius > 0.75) radius = CONFIG.car.fallbackWheelRadius;
    const steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.copy(centre);
    holder.add(steer); steer.add(spin);
    holder.updateMatrixWorld(true);
    nodes.forEach((n) => { spin.attach(n); n.traverse((o) => objs.add(o)); });
    for (const n of (split && split.hold[k]) || []) { steer.attach(n); objs.add(n); }   // суппорты: не вращаются
    wheels.push({ steer, spin, radius, front: k[0] === 'f', y0: centre.y });
  }
  return { wheels, objs };
}

// ---------- глянцевый белый кузов, стёкла/фары/диски/резина не трогаем ----------
function paintBody(holder, wheelObjs, cfg, log, key) {
  const paintBase = new THREE.MeshPhysicalMaterial({
    color: CONFIG.car.paintColor, metalness: 0.55, roughness: 0.28,
    clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3,
  });
  const cache = new Map();
  const paintFor = (src) => {
    let p = cache.get(src);
    if (!p) {
      p = paintBase.clone(); p.name = 'body_paint_white';
      if (src.normalMap) { p.normalMap = src.normalMap; p.normalScale = src.normalScale.clone(); }
      if (src.aoMap) p.aoMap = src.aoMap;
      cache.set(src, p);
    }
    return p;
  };

  const skip = (cfg.skipMaterials || []).map((s) => s.toLowerCase());
  const force = (cfg.paintMaterials || []).map((s) => s.toLowerCase());
  const body = holder.getObjectByName('car_body');
  const meshes = [];
  (body || holder).traverse((o) => { if (o.isMesh && !wheelObjs.has(o)) meshes.push(o); });

  let targets = meshes;
  if (!body) {
    const named = meshes.filter((m) => matsOf(m).some((x) => /body|paint/i.test(x.name || '')));
    if (named.length) targets = named;
  }

  const painted = new Set(), skipped = new Set();
  for (const m of targets) {
    const out = matsOf(m).map((mat) => {
      const nm = (mat.name || '').toLowerCase();
      const label = mat.name || m.name || '?';
      const forced = force.includes(nm);
      const skipIt = skip.includes(nm) ||
        (!forced && (isGlassLike(mat, m) || RX_WHEELPART.test(`${m.name} ${mat.name}`) || RX_KEEP.test(`${m.name} ${mat.name}`)));
      if (skipIt) { skipped.add(label); return mat; }
      painted.add(label); return paintFor(mat);
    });
    m.material = Array.isArray(m.material) ? out : out[0];
  }
  log.log(`${key}: покрашено [${[...painted].join(', ')}] · не тронуто [${[...skipped].join(', ')}]`);
}

// ---------- фейковая тень ----------
function makeShadow(w, l) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.6)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.3)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: false }),
  );
  m.scale.set(w * 1.35, 1, l * 1.2); m.position.y = 0.04; m.renderOrder = 1;
  return m;
}

// Битая модель не должна ронять игру: при любой ошибке сборки ставим машину-заглушку.
export function createCarVisual(assets, key, log) {
  try {
    return buildCarVisual(assets, key, log, false);
  } catch (e) {
    log.warn(`${key}: ошибка модели (${(e && e.message) || e}) — ставлю заглушку`);
    return buildCarVisual(assets, key, log, true);
  }
}

function buildCarVisual(assets, key, log, forcePlaceholder) {
  const cfg = CONFIG.cars[key] || {};
  const fileKey = cfg.file || key;
  const root = new THREE.Group(), tilt = new THREE.Group(), holder = new THREE.Group();
  root.add(tilt); tilt.add(holder);

  const real = !forcePlaceholder && assets.has(fileKey);
  const model = real ? assets.spawn(fileKey, cfg.node || null) : buildPlaceholderCar();
  if (real && cfg.node) {                              // пак: <id>_body, <id>_fl… -> стандартные имена
    for (const o of model.children) {
      const part = o.name.slice(cfg.node.length + 1);
      o.name = part === 'body' ? 'car_body' : `wheel_${part}`;
    }
  }
  if (!real) log.warn(`${key}: машина-заглушка`);
  // в одном .glb может лежать несколько машин — лишние узлы убираем
  for (const n of cfg.drop || []) { const o = model.getObjectByName(n); if (o) o.removeFromParent(); }
  holder.add(model);

  normalize(holder, model, cfg, log, key);
  const { wheels, objs } = setupWheels(holder, log, key, real && cfg.splitWheels ? splitWheels(holder) : null);
  if (cfg.paint !== false) paintBody(holder, objs, cfg, log, key);

  const box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  // высота капота для камеры: луч сверху вниз перед лобовым стеклом
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 10, size.z * 0.22), new THREE.Vector3(0, -1, 0)).intersectObject(holder, true)[0];
  const hoodY = cfg.hoodY || (hit ? hit.point.y : size.y * 0.7) + 0.28;
  root.add(makeShadow(size.x, size.z));

  let spinAngle = 0, roll = 0, pitch = 0, rollV = 0, pitchV = 0;
  const w0 = (cfg.phys && cfg.phys.susp) || 9;       // жёсткость подвески
  const rollK = cfg.rollK || 1;
  return {
    key, root, size, hoodY, hoodZ: cfg.hoodZ, holder, tilt, wheels, wheelObjs: objs,   // для тюнинга в СТО
    rear: wheels.filter((w) => !w.front).map((w) => w.steer.position),   // для дыма и следов
    update(dt, b, y = 0) {
      root.position.set(b.x, y, b.z);
      root.rotation.y = b.heading;
      spinAngle += b.vf * dt;
      for (const w of wheels) {
        w.spin.rotation.x = spinAngle / w.radius;
        if (w.front) w.steer.rotation.y = b.steerAngle;
      }
      const h = Math.min(dt, 0.033);                 // пружина с демпфером
      const rt = clamp(b.yawRate * b.vf * 0.0022 * rollK, -0.07 * rollK, 0.07 * rollK);
      const pt = clamp(-b.af * 0.0028 * Math.sqrt(rollK), -0.05, 0.05);
      rollV += ((rt - roll) * w0 * w0 - rollV * w0 * 1.1) * h; roll += rollV * h;
      pitchV += ((pt - pitch) * w0 * w0 - pitchV * w0 * 1.1) * h; pitch += pitchV * h;
      tilt.rotation.set(pitch, 0, roll);
      // кузов кренится, а колёса остаются на асфальте
      for (const w of wheels) w.steer.position.y = w.y0 - w.steer.position.x * roll + w.steer.position.z * pitch;
    },
  };
}