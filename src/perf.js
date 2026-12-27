import * as THREE from 'three';

// Статичному городу хватает Lambert — он в разы дешевле PBR на телефоне.
const cache = new Map();
export function cheap(m) {
  if (Array.isArray(m)) return m.map(cheap);
  if (!m.isMeshStandardMaterial) return m;
  let c = cache.get(m);
  if (!c) {
    c = new THREE.MeshLambertMaterial();
    for (const k of ['name', 'map', 'emissiveMap', 'emissiveIntensity', 'transparent', 'opacity',
      'alphaTest', 'side', 'flatShading', 'vertexColors', 'depthWrite']) c[k] = m[k];
    c.color.copy(m.color); c.emissive.copy(m.emissive);
    cache.set(m, c);
  }
  return c;
}

// Динамическое разрешение: FPS падает — снижаем pixelRatio, есть запас — возвращаем.
export function autoResolution(renderer, max) {
  const limit = () => Math.min(devicePixelRatio || 1, max());
  let ratio = limit(), t = 0, n = 0, top = ratio;
  const apply = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); };
  const tick = (raw) => {
    if (raw > 0.25) return;                    // пауза или свёрнутая вкладка
    t += raw; n++;
    if (t < 1.5) return;
    const fps = n / t; t = 0; n = 0;
    const next = fps < 50 ? Math.max(Math.min(1, top), ratio - 0.1) : fps > 57 ? Math.min(top, ratio + 0.1) : ratio;
    if (next !== ratio) { ratio = next; apply(); }
  };
  tick.reset = () => { top = ratio = limit(); t = n = 0; apply(); };
  return tick;
}
