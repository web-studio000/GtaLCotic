import { CONFIG } from './config.js';
import { lineCoord, N } from './layout.js';

// Круглая мини-карта: вся карта один раз рисуется в буфер (1 пиксель = 1 м), потом каждый кадр
// вырезается круг вокруг машины и поворачивается так, чтобы нос смотрел вверх.
const OX = 640, OZ = 560, MW = 1280, MH = 1200;   // буфер покрывает x∈[-640,640], z∈[-560,640]
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

// Маршрут по сетке улиц: от машины до въезда выбранного СТО.
const LINES = [-CONFIG.world.ringOffset, CONFIG.world.ringOffset];
for (let k = 0; k <= N; k++) LINES.push(lineCoord(k));
const nearest = (v) => LINES.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

export function findRoute(x, z, poi) {
  const lx = nearest(x), lz = nearest(z);
  const vert = Math.abs(x - lx) < Math.abs(z - lz);           // на какой улице машина
  const s = vert ? [lx, z] : [x, lz], e = poi.road;
  const eVert = Math.abs(e[0] - nearest(e[0])) < 0.1;
  const mid = [];
  if (vert !== eVert) mid.push(vert ? [s[0], e[1]] : [e[0], s[1]]);
  else {
    const a = vert ? 1 : 0, c = 1 - a;                        // a — ось вдоль улицы
    if (Math.abs(s[c] - e[c]) > 0.1) {
      const h = LINES.reduce((p, q) => (Math.abs(s[a] - q) + Math.abs(e[a] - q) < Math.abs(s[a] - p) + Math.abs(e[a] - p) ? q : p));
      mid.push(vert ? [s[0], h] : [h, s[1]], vert ? [e[0], h] : [h, e[1]]);
    }
  }
  return [[x, z], s, ...mid, e, [poi.mx, poi.mz]];
}
const routeLength = (r) => r.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - r[i][0], p[1] - r[i][1]), 0);
function stroke(g, pts, X, Y, width) {
  g.save();
  g.strokeStyle = '#21e6ff'; g.lineWidth = width; g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  pts.forEach(([px, pz], i) => (i ? g.lineTo(X(px), Y(pz)) : g.moveTo(X(px), Y(pz))));
  g.stroke();
  g.restore();
}

export class Minimap {
  constructor(canvas, mapData, { range = 130 } = {}) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.range = range;
    this.off = document.createElement('canvas');
    this.off.width = MW; this.off.height = MH;
    this._paint(this.off.getContext('2d'), mapData);
    this.pois = mapData.pois || [];
    const NAMES = { b_bank: ['🏦', 'Банк'], b_hospital: ['🏥', 'Больница'], b_skin: ['👕', 'Одежда'], b_salon: ['🚗', 'Автосалон'],
      b_supermarket: ['🛒', 'Гипермаркет'], b_police: ['👮', 'Полиция'], b_tuning: ['🛠', 'Тюнинг'], b_warehouse: ['📦', 'Склад'] };
    this.marks = Object.entries(NAMES).filter(([k]) => mapData.places[k])
      .map(([k, [icon, name]]) => ({ icon, name, x: mapData.places[k].x, z: mapData.places[k].z }));
    this.marks.push({ icon: '🏖', name: 'Пляж', x: 140, z: 530 }, { icon: '⚓', name: 'Пирс', x: 300, z: 580 });
    this.resize();
    this._buildFull();
  }

  // полноэкранная карта: создаётся из кода, index.html менять не нужно
  _buildFull() {
    const el = (tag, css, parent) => {
      const e = document.createElement(tag); e.style.cssText = css; parent.appendChild(e); return e;
    };
    this.full = el('div', 'position:fixed;inset:0;z-index:7;display:none;flex-direction:column;gap:8px;background:rgba(8,11,16,.96);'
      + 'padding:calc(10px + env(safe-area-inset-top)) 10px calc(10px + env(safe-area-inset-bottom));box-sizing:border-box', document.body);
    const head = el('div', 'display:flex;justify-content:space-between;align-items:center;font:700 18px system-ui', this.full);
    el('span', '', head).textContent = 'Карта города';
    const close = el('button', 'height:44px;padding:0 18px;border:0;border-radius:12px;background:#2a3140;color:#fff;font:700 15px system-ui', head);
    close.textContent = '✕ Закрыть';
    this.big = el('canvas', 'position:static;flex:1;min-height:0;width:100%', this.full);
    // выбор тюнинг-центра: кнопкой снизу или нажатием на 🔧 на карте
    this.target = null; this.view = null; this.last = null;
    const bar = el('div', 'display:flex;gap:6px', this.full);
    const css = 'flex:1;min-height:52px;border:2px solid transparent;border-radius:12px;background:#2a3140;color:#fff;font:700 13px system-ui';
    const stos = this.pois.filter((p) => p.type === 'sto');
    const buttons = stos.map((p) => { const b = el('button', css, bar); b.addEventListener('click', () => select(p)); return [p, b]; });
    const reset = el('button', css, bar);
    reset.textContent = '✕ Сброс';
    reset.addEventListener('click', () => select(null));
    const select = (p) => { this.target = p; if (this.last) this._drawFull(...this.last); };
    this.labels = () => buttons.forEach(([p, b]) => {
      const len = this.last ? Math.round(routeLength(findRoute(this.last[0], this.last[1], p)) / 10) * 10 : 0;
      const text = `🔧 ${p.name} · ${len} м`;
      if (b.textContent !== text) b.textContent = text;
      b.style.borderColor = p === this.target ? '#21e6ff' : 'transparent';
    });
    this.big.addEventListener('click', (e) => {
      if (!this.view) return;
      const r = this.big.getBoundingClientRect(), { k, ox, oy, dpr } = this.view;
      const x = ((e.clientX - r.left) * dpr - ox) / k - OX, z = ((e.clientY - r.top) * dpr - oy) / k - OZ;
      const p = stos.find((q) => Math.hypot(q.x - x, q.z - z) * k < 28 * dpr);
      if (p) select(p);
    });
    el('div', 'text-align:center;font:600 13px system-ui;color:#9fb3cc', this.full).textContent = '🛒 Магазин · 🔧 СТО · ▲ Вы';
    this.opened = false;
    const toggle = (on) => { this.opened = on; this.full.style.display = on ? 'flex' : 'none'; };
    this.cv.style.pointerEvents = 'auto';
    this.cv.addEventListener('click', () => toggle(true));
    close.addEventListener('click', () => toggle(false));
  }

  _drawFull(x, z, heading) {
    const cv = this.big, dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d'), k = Math.min(w / MW, h / MH);
    const ox = (w - MW * k) / 2, oy = (h - MH * k) / 2;
    const X = (v) => ox + (v + OX) * k, Y = (v) => oy + (v + OZ) * k;
    this.view = { k, ox, oy, dpr };
    this.labels();
    g.clearRect(0, 0, w, h);
    g.drawImage(this.off, ox, oy, MW * k, MH * k);

    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${11 * dpr}px system-ui`; g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = '#fff';
    for (const [t, lx, lz] of [['ЦЕНТР', 0, -160], ['ЖИЛОЙ РАЙОН', -360, -240], ['ПРОМЗОНА', -400, 230],
      ['ПОРТ', -240, 400], ['ПРИГОРОД', 240, 280], ['ПЛЯЖ', 200, 534], ['МОРЕ', -150, 602]]) {
      g.strokeText(t, X(lx), Y(lz)); g.fillText(t, X(lx), Y(lz));
    }
    g.font = `${9 * dpr}px system-ui`;
    for (const p of this.pois) {
      g.fillStyle = p.type === 'sto' ? '#ff9f43' : '#3b82f6';
      g.beginPath(); g.arc(X(p.x), Y(p.z), 7 * dpr, 0, Math.PI * 2); g.fill();
      g.fillText(p.type === 'sto' ? '🔧' : '🛒', X(p.x), Y(p.z));
    }
    if (this.target) stroke(g, findRoute(x, z, this.target), X, Y, 4 * dpr);
    for (const m of this.marks) {
      g.font = `${15 * dpr}px system-ui`; g.fillStyle = '#fff'; g.fillText(m.icon, X(m.x), Y(m.z));
      g.font = `700 ${9 * dpr}px system-ui`; g.strokeText(m.name, X(m.x), Y(m.z) + 13 * dpr); g.fillText(m.name, X(m.x), Y(m.z) + 13 * dpr);
    }
    const a = 11 * dpr;
    g.save(); g.translate(X(x), Y(z)); g.rotate(Math.PI - heading);
    g.fillStyle = '#ffd24a'; g.strokeStyle = '#111'; g.lineWidth = 2 * dpr;
    g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.7, a * 0.8); g.lineTo(0, a * 0.4); g.lineTo(-a * 0.7, a * 0.8); g.closePath();
    g.fill(); g.stroke(); g.restore();
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2), css = this.cv.clientWidth || 128;
    this.cv.width = this.cv.height = Math.round(css * dpr);
  }

  _paint(g, m) {
    const W = CONFIG.world, B = W.bound, SZ = W.shoreZ, R = W.ringOffset;
    const rect = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect(x0 + OX, z0 + OZ, x1 - x0, z1 - z0); };

    rect(-OX, -OZ, OX, MH - OZ, '#4c6b43');                       // трава/лес
    rect(-OX, SZ, OX, MH - OZ, '#2f7fa8');                        // море
    rect(-R - 90, 80, -B, SZ, '#7a7d82');                         // промзона на западе
    rect(-B, 510, 0, SZ, '#8d9096');                              // порт
    rect(0, 510, B, SZ, '#e3d3a1');                               // пляж
    rect(297, 510, 303, 612, '#8b6b45');                          // пирс

    // дороги: сетка улиц + кольцевая
    const lines = [-R, R];
    for (let k = 0; k <= N; k++) lines.push(lineCoord(k));
    for (const v of lines) {
      rect(v - 10, -R - 10, v + 10, R + 10, '#3b3d42');
      rect(-R - 10, v - 10, R + 10, v + 10, '#3b3d42');
    }
    // осевая разметка
    for (const v of lines) {
      for (let u = -R; u < R; u += 16) { rect(v - 0.6, u, v + 0.6, u + 8, '#cbb96a'); rect(u, v - 0.6, u + 8, v + 0.6, '#cbb96a'); }
    }
    // кварталы: тротуар, двор по цвету района
    for (const b of m.blocks) {
      rect(b.x - 30, b.z - 30, b.x + 30, b.z + 30, hex(b.sidewalk));
      rect(b.x - 26, b.z - 26, b.x + 26, b.z + 26, hex(b.yard));
    }
    for (const r of m.yards || []) rect(r[0], r[1], r[2], r[3], '#7a7d82');
    for (const r of m.buildings) rect(r[0], r[1], r[2], r[3], '#6d7078');
    // парковки (светлее двора) — видно, куда заезжать
    for (const r of m.parkings) rect(r[0], r[1], r[2], r[3], '#2f3136');
  }

  draw(x, z, heading) {
    this.last = [x, z, heading];
    if (this.target && Math.hypot(x - this.target.mx, z - this.target.mz) < 8) this.target = null;   // приехали
    if (this.opened) { this._drawFull(x, z, heading); return; }
    const c = this.ctx, S = this.cv.width, R = S / 2, k = R / this.range;
    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#1b1e24'; c.fillRect(0, 0, S, S);
    c.translate(R, R);
    c.rotate(heading + Math.PI);                                  // нос машины — вверх
    c.scale(k, k);
    c.drawImage(this.off, -(x + OX), -(z + OZ));
    if (this.target) stroke(c, findRoute(x, z, this.target), (v) => v - x, (v) => v - z, 6);
    c.restore();

    // значки зданий: дальние прижаты к краю круга
    c.font = `${Math.round(S * 0.12)}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    const a = heading + Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    for (const m of this.marks) {
      let px = ((m.x - x) * ca - (m.z - z) * sa) * k, py = ((m.x - x) * sa + (m.z - z) * ca) * k;
      const d = Math.hypot(px, py), lim = R * 0.82;
      if (d > lim) {
        if (!/Банк|Больница|Одежда|Автосалон/.test(m.name)) continue;
        px *= lim / d; py *= lim / d;
      }
      c.fillText(m.icon, R + px, R + py);
    }

    // стрелка игрока
    c.save(); c.translate(R, R);
    c.fillStyle = '#ffd24a'; c.strokeStyle = '#1b1e24'; c.lineWidth = S * 0.012;
    c.beginPath(); c.moveTo(0, -S * 0.075); c.lineTo(S * 0.05, S * 0.055); c.lineTo(0, S * 0.03); c.lineTo(-S * 0.05, S * 0.055); c.closePath();
    c.fill(); c.stroke();
    c.restore();

    // рамка и «С» (север) по краю
    c.lineWidth = S * 0.025; c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.arc(R, R, R - c.lineWidth / 2, 0, Math.PI * 2); c.stroke();
    const th = heading + Math.PI, nr = R - S * 0.09;
    c.fillStyle = '#ff5a5a'; c.font = `700 ${Math.round(S * 0.13)}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('С', R + nr * Math.sin(th), R - nr * Math.cos(th));
  }
}
