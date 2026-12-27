import * as THREE from 'three';
import { CONFIG } from './config.js';

const PACKS = new Set(['roads', 'road_props', 'nature_park', 'city_yard', 'industrial_beach']);
const f = (n) => n.toFixed(2);

function tris(o) {
  let t = 0;
  o.traverse((m) => {
    if (m.isMesh && m.geometry) {
      const g = m.geometry;
      t += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });
  return Math.round(t);
}

function box(o) {
  o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o);
  return { b, s: b.getSize(new THREE.Vector3()) };
}

const bb = (b) => `x[${f(b.min.x)}..${f(b.max.x)}] y[${f(b.min.y)}..${f(b.max.y)}] z[${f(b.min.z)}..${f(b.max.z)}]`;

function tree(o, depth, maxDepth, out, ind) {
  let mats = '';
  if (o.isMesh) mats = ' mat: ' + (Array.isArray(o.material) ? o.material : [o.material]).map((m) => m.name || '(без имени)').join(' | ');
  out.push(`${ind}${o.name || '(без имени)'} [${o.type}]${mats}`);
  if (depth < maxDepth) for (const c of o.children) tree(c, depth + 1, maxDepth, out, ind + '  ');
}

export function buildReport(assets, debugLines) {
  const L = [];
  L.push('=== ОТЧЁТ ПО МОДЕЛЯМ ===');
  L.push('Размеры в метрах X×Y×Z; bbox считается от pivot узла (должен быть X,Z около 0, Y от 0).', '');
  for (const [key, url] of Object.entries(CONFIG.files)) {
    const root = assets.files.get(key);
    if (!root) { L.push(`✘ [${key}] ${url} — НЕ ЗАГРУЗИЛСЯ (стоит заглушка)`, ''); continue; }
    L.push(`✔ [${key}] ${url} · треугольников: ${tris(root)}`);
    if (PACKS.has(key)) {
      let kids = root.children;
      while (kids.length === 1 && kids[0].children.length > 1) kids = kids[0].children;   // обёртка -> внутренние узлы
      for (const c of kids) {
        if (!c.name) { L.push('  (узел без имени)'); continue; }
        const node = assets.spawn(key, c.name);
        const { b, s } = box(node);
        L.push(`  ${c.name}  ${f(s.x)}×${f(s.y)}×${f(s.z)}  ${bb(b)}  tri:${tris(node)}`);
      }
    } else {
      const { b, s } = box(root);
      L.push(`  размер ${f(s.x)}×${f(s.y)}×${f(s.z)}  ${bb(b)}`);
      tree(root, 0, key.startsWith('car_') ? 6 : 2, L, '  ');
    }
    L.push('');
  }
  L.push('=== ЛОГ ИГРЫ ===', ...debugLines);
  return L.join('\n');
}

export function initNamesUI(getText, isOpenRef) {
  const wrap = document.getElementById('names');
  const ta = document.getElementById('namesText');
  const copyBtn = document.getElementById('namesCopy');
  const close = document.getElementById('namesClose');
  const open = document.getElementById('namesBtn');

  const show = () => { ta.value = getText(); wrap.hidden = false; isOpenRef.open = true; };
  const hide = () => { wrap.hidden = true; isOpenRef.open = false; };

  copyBtn.addEventListener('click', async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (e) {
      ta.focus(); ta.select(); ta.setSelectionRange(0, 1e9);
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    }
    copyBtn.textContent = ok ? 'Скопировано ✔' : 'Выдели текст вручную';
    setTimeout(() => { copyBtn.textContent = 'Скопировать'; }, 2000);
  });
  close.addEventListener('click', hide);
  if (open) open.addEventListener('click', show);
  return { show, hide };
}
