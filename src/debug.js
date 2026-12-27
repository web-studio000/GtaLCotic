// Экранная отладка для телефона: FPS + лог. Тап по FPS — показать/скрыть лог.
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export class Debug {
  constructor() {
    this.fpsEl = document.getElementById('fps');
    this.panel = document.getElementById('debug');
    this.lines = [];
    this.plain = [];
    this.acc = 0; this.frames = 0;
    this.fpsEl.addEventListener('pointerdown', () => { this.panel.hidden = !this.panel.hidden; });
    addEventListener('error', (e) => this.error(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`));
    addEventListener('unhandledrejection', (e) => this.error('promise: ' + ((e.reason && e.reason.message) || e.reason)));
  }
  _push(cls, msg) {
    this.plain.push(`[${cls}] ${msg}`);
    this.lines.push(`<div class="${cls}">${esc(msg)}</div>`);
    if (this.lines.length > 80) this.lines.shift();
    this.panel.innerHTML = this.lines.join('');
    this.panel.scrollTop = 1e9;
  }
  log(m) { this._push('log', m); }
  warn(m) { this._push('warn', m); }
  error(m) { this._push('error', m); this.panel.hidden = false; }
  frame(dt, renderer) {
    this.acc += dt; this.frames++;
    if (this.acc >= 0.5) {
      const i = renderer.info.render;
      this.fpsEl.textContent = `${Math.round(this.frames / this.acc)} fps · ${i.calls} calls · ${(i.triangles / 1000).toFixed(0)}k tri`;
      this.acc = 0; this.frames = 0;
    }
  }
}
