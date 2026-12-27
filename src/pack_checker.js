// pack_checker.js — проверяет загруженные .glb: объекты внутри, габариты Box3 и что не стоит на карте.
// Вызов (после постройки города):  checkPacks({ assets, scene, config: CONFIG, manifest: ASSETS_MANIFEST });
import * as THREE from 'three';

const baseName = (p) => p.split('/').pop();

// Объекты пака: дети сцены; одиночную группу-обёртку (city_yard_pack и т.п.) раскрываем.
function packNodes(root) {
  let list = root.children;
  while (list.length === 1 && !list[0].isMesh && list[0].children.length) list = list[0].children;
  return list;
}

function sizeOf(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return '—';
  const s = box.getSize(new THREE.Vector3());
  return `${s.x.toFixed(1)}×${s.y.toFixed(1)}×${s.z.toFixed(1)}`;
}

// InstancedMesh и клоны используют ту же геометрию, что и исходный .glb — по ней и узнаём, что стоит.
function isPlaced(obj, used) {
  let found = false;
  obj.traverse((o) => { if (o.isMesh && used.has(o.geometry)) found = true; });
  return found;
}

export function checkPacks({ assets, scene, config, manifest = [], show = true }) {
  const used = new Set();
  scene.traverse((o) => { if (o.isMesh) used.add(o.geometry); });

  const lines = [], missing = [], seen = new Set();
  for (const [key, root] of assets.files) {
    if (seen.has(root)) continue;            // fallback-ключи ссылаются на тот же файл
    seen.add(root);
    root.updateMatrixWorld(true);
    const url = config.files[key] || key;
    const entry = manifest.find((a) => a.key === key);
    const isPack = entry ? entry.type === 'pack' : /pack|set|traffic|road/i.test(url);
    const garage = key.startsWith('car_') || key === 'traffic';   // на сцене только выбранная машина
    lines.push('', `■ ${key}  (${baseName(url)})`);
    for (const node of isPack ? packNodes(root) : [root]) {
      const name = isPack ? node.name : 'весь файл';
      const ok = isPlaced(node, used);
      lines.push(`  ${ok ? '✅' : garage ? '🚗' : '❌'} ${name}  ${sizeOf(node)} м`);
      if (!ok && !garage) missing.push(`${key} / ${name}`);
    }
  }

  const failed = Object.keys(config.files).filter((k) => !assets.files.has(k)
    || (config.fallbacks?.[k] && assets.files.get(k) === assets.files.get(config.fallbacks[k])));
  const connected = new Set(Object.values(config.files).map(baseName));
  const unused = manifest.filter((a) => !(a.key in config.files)
    && !connected.has(baseName(a.old)) && a.status !== 'reserved');

  const block = (title, arr) => [`${title}: ${arr.length}`, ...arr.map((s) => `  • ${s}`), ''];
  const report = [
    ...block('❌ Загружено, но не на карте', missing),
    ...block('⚠️ Не загрузилось (заглушка или замена)', failed),
    ...block('📦 Есть в реестре, но не подключено', unused.map((a) => `${a.key} — ${baseName(a.old)}`)),
    '✅ на карте   ❌ не расставлено   🚗 гараж/меню',
    ...lines,
  ].join('\n');

  console.log(report);
  if (show) showPanel(report);
  return { missing, failed, unused, report };
}

// Панель для телефона: прокручивается, закрывается касанием по кнопке.
function showPanel(text) {
  document.getElementById('pack-report')?.remove();
  const panel = document.createElement('div');
  panel.id = 'pack-report';
  panel.style.cssText = 'position:fixed;inset:0;z-index:9999;overflow:auto;background:#10141af2;color:#e8edf2;'
    + 'padding:12px;font:12px/1.5 monospace;touch-action:pan-y;user-select:text';
  const close = document.createElement('button');
  close.textContent = '✕ Закрыть';
  close.style.cssText = 'position:sticky;top:0;float:right;padding:10px 14px;font-size:14px';
  close.onclick = () => panel.remove();
  const pre = document.createElement('pre');
  pre.textContent = text;
  pre.style.whiteSpace = 'pre-wrap';
  panel.append(close, pre);
  document.body.append(panel);
}
