import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CONFIG } from './config.js';

const phGeo = new Map();
const phMats = new Map();
function phMaterial(name) {
  let m = phMats.get(name);
  if (m) return m;
  let color;
  if (/^road_cross|^road_straight/.test(name)) color = 0x3b3d42;
  else if (/tree|bush|hedge/.test(name)) color = 0x3f8f3f;
  else if (/lamp|light|sign/.test(name)) color = 0xd0d0d0;
  else if (/container/.test(name)) color = 0xc0472a;
  else if (/beach/.test(name)) color = 0xf2c14e;
  else if (/fence|barrier/.test(name)) color = 0x8a8a8a;
  else {
    let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    color = new THREE.Color().setHSL((h % 360) / 360, 0.5, 0.55).getHex();
  }
  m = new THREE.MeshLambertMaterial({ color });
  phMats.set(name, m);
  return m;
}

/** Файл открылся, но внутри пусто или битые координаты — считаем это ошибкой загрузки. */
function validate(root) {
  if (!root) throw new Error('нет сцены');
  root.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  if (![s.x, s.y, s.z].every(Number.isFinite) || Math.max(s.x, s.y, s.z) <= 0) throw new Error('пустая или битая геометрия');
}

export class Assets {
  constructor(log) {
    this.log = log;
    this.loader = new GLTFLoader();
    this.files = new Map();   // key -> gltf.scene
    this.warned = new Set();
  }

  async loadAll(onProgress) {
    const entries = Object.entries(CONFIG.files);
    let done = 0;
    await Promise.all(entries.map(async ([key, url]) => {
      try {
        const gltf = await this.loader.loadAsync(encodeURI(url));
        validate(gltf.scene);
        this._prepare(key, gltf.scene);
        this.files.set(key, gltf.scene);
      } catch (e) {
        this.log.warn(`GLB не найден/не загрузился: ${key} (${url}): ${(e && e.message) || e} — будет заглушка`);
      }
      onProgress(++done / entries.length);
    }));
    for (const [k, fb] of Object.entries(CONFIG.fallbacks || {})) {
      if (!this.files.has(k) && this.files.has(fb)) {
        this.files.set(k, this.files.get(fb));
        this.log.log(`${k}: нет файла, временно использую ${fb}`);
      }
    }
  }

  /** Масштаб по CONFIG.fit и посадка зданий на землю (y=0). */
  _prepare(key, root) {
    root.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.map) m.map.anisotropy = 8; });
    const f = CONFIG.fit && CONFIG.fit[key];
    if (f) {
      root.updateMatrixWorld(true);
      const s = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
      const k = f.height ? f.height / s.y : f.maxXZ ? f.maxXZ / Math.max(s.x, s.z) : (f.scale || 1);
      root.scale.multiplyScalar(k);
      this.log.log(`${key}: масштаб ×${k.toFixed(3)}`);
    }
    if (key.startsWith('b_')) {
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      root.position.y -= box.min.y;
    }
  }

  has(key) { return this.files.has(key); }

  /** Выводит в отладочную панель имена моделей внутри пака (чтобы сверить названия). */
  dumpNames(key) {
    const root = this.files.get(key);
    if (!root) return;
    this.log.log(`[${key}] ${root.children.map((c) => c.name).join(', ')}`);
  }

  /**
   * Клон модели. spawn('road_props','street_lamp') — модель из пака (позиция сбрасывается в 0,0,0);
   * spawn('b_federation') — целый файл. Если нет файла/узла — оранжевая заглушка.
   */
  spawn(fileKey, nodeName = null) {
    const root = this.files.get(fileKey);
    let src = root;
    if (root && nodeName) {
      src = root.getObjectByName(nodeName);
      if (!src) this._warnOnce(`${fileKey}/${nodeName}`, `Узел "${nodeName}" не найден в ${fileKey} — заглушка`);
    }
    if (!src) return this.placeholder(nodeName || fileKey);
    const obj = cloneSkinned(src);
    if (nodeName) {
      obj.position.set(0, 0, 0);   // модели в паках стоят в ряд по X
      // в city_yard геометрия «запечена» со смещением по X — возвращаем центр основания в 0 (если смещение > 3 м)
      const c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
      if (Math.abs(c.x) > 3) obj.position.x -= c.x;
      if (Math.abs(c.z) > 3) obj.position.z -= c.z;
    }
    return obj;
  }

  placeholder(name) {
    const [x, y, z] = CONFIG.placeholderSizes[name] || [2, 2, 2];
    let geo = phGeo.get(name);
    if (!geo) {
      geo = new THREE.BoxGeometry(x, y, z).translate(0, y / 2, 0); // pivot по низу
      phGeo.set(name, geo);
    }
    const m = new THREE.Mesh(geo, phMaterial(name));
    m.name = name;
    m.userData.placeholder = true;
    return m;
  }

  _warnOnce(id, msg) {
    if (this.warned.has(id)) return;
    this.warned.add(id);
    this.log.warn(msg);
  }
}
