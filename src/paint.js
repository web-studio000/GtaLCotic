import * as THREE from 'three';

export const FINISH = [['Глянец', 0], ['Металлик', 1], ['Мат', 2]];
const PBR = [[0.3, 0.22], [0.85, 0.3], [0.1, 0.85]];   // [metalness, roughness]

// Кузов и стёкла на одной текстуре: перекрашиваем только пиксели «заводского» цвета.
function addMask(m, k) {
  const u = { uPaint: { value: new THREE.Color() }, uOn: { value: 0 },
    uKey: { value: new THREE.Vector4(k.h || 0, k.tol || 0, k.white ? 1 : 0, k.ref || 0.75) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = 'uniform vec3 uPaint; uniform float uOn; uniform vec4 uKey;\n' +
      sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  vec3 s = pow(diffuseColor.rgb, vec3(0.4545));
  float hi = max(s.r, max(s.g, s.b)), d = hi - min(s.r, min(s.g, s.b)), sat = d / max(hi, 0.001), h = 0.0;
  if (d > 0.0) h = hi == s.r ? mod((s.g - s.b) / d, 6.0) : hi == s.g ? (s.b - s.r) / d + 2.0 : (s.r - s.g) / d + 4.0;
  float dh = abs(h / 6.0 - uKey.x); dh = min(dh, 1.0 - dh);
  float mask = uKey.z > 0.5 ? step(sat, 0.14) * smoothstep(0.45, 0.6, hi)
    : (1.0 - smoothstep(uKey.y * 0.75, uKey.y, dh)) * smoothstep(0.25, 0.45, sat) * smoothstep(0.06, 0.14, hi);
  float shade = pow(clamp(hi / uKey.w, 0.0, 1.25), 2.2);
  diffuseColor.rgb = mix(diffuseColor.rgb, uPaint * shade, mask * uOn);`);
  };
  m.customProgramCacheKey = () => 'carpaint';
  m.userData.u = u;
}

// Пак traffic.glb: готовая маска краски лежит в emissiveMap (сам emissive чёрный и не светится).
function addTexMask(m) {
  const u = { uPaint: { value: new THREE.Color() }, uOn: { value: 0 }, uRef: { value: m.userData.ref || 0.75 } };
  delete m.userData.ref;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = 'uniform vec3 uPaint; uniform float uOn; uniform float uRef;\n' +
      sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float mask = texture2D(emissiveMap, vEmissiveMapUv).r;
  float hi = pow(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.4545);
  diffuseColor.rgb = mix(diffuseColor.rgb, uPaint * pow(clamp(hi / uRef, 0.0, 1.25), 2.2), mask * uOn);`);
  };
  m.customProgramCacheKey = () => 'carpaint-tex';
  m.userData.u = u;
}

// Клоны материалов кузова — свои у каждой машины.
export function collectBody(visual, cfg) {
  const body = new Map(), names = cfg.paintMaterials || [];
  visual.holder.traverse((o) => {
    if (!o.isMesh || visual.wheelObjs.has(o)) return;
    const list = [].concat(o.material).map((src) => {
      const n = src.name || '';
      const glass = src.transparent || src.opacity < 0.99 || /glass|window|light|lamp|grill/i.test(n);
      const hit = cfg.paintTex ? !!src.emissiveMap : cfg.paintMask ? !!src.map : !glass && (names.includes(n) || /body|paint|kuzov/i.test(n));
      if (!hit) return src;
      if (!body.has(src)) {
        const c = src.clone();
        c.userData = { ref: src.userData.ref, color: c.color.clone(), metalness: c.metalness, roughness: c.roughness };
        if (cfg.paintMask) addMask(c, cfg.paintMask);
        if (cfg.paintTex) addTexMask(c);
        body.set(src, c);
      }
      return body.get(src);
    });
    o.material = Array.isArray(o.material) ? list : list[0];
  });
  return body;
}

export function paintCar(body, hex, finish = 0) {
  body.forEach((m) => {
    const d = m.userData, u = d.u;
    if (u) { u.uOn.value = hex ? 1 : 0; if (hex) u.uPaint.value.set(hex); }
    else if (hex) m.color.set(hex); else m.color.copy(d.color);
    [m.metalness, m.roughness] = hex ? PBR[finish] : [d.metalness, d.roughness];
  });
}

// Очистка GPU-памяти при смене машины. Общие текстуры моделей не трогаем.
export function disposeCar(visual) {
  const geos = new Set(), mats = new Set();
  visual.root.traverse((o) => {
    if (!o.isMesh) return;
    geos.add(o.geometry);
    for (const m of [].concat(o.material)) mats.add(m);
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => { if (m.isMeshBasicMaterial && m.map) m.map.dispose(); m.dispose(); });
}
