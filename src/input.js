// Управление: слева кнопки ◀ ▶ (руль), справа ГАЗ / ТОРМОЗ / РУЧНИК. На ПК — стрелки/WASD + пробел.
// Руль плавный: пока держишь кнопку — угол нарастает, отпустил — сам возвращается в центр.
export class Input {
  constructor() {
    this.steer = 0;                                   // -1 лево … +1 право (сглаженное)
    this.left = false; this.right = false;
    this.gas = false; this.brake = false; this.hand = false;
    this.keys = new Set();

    const hold = (id, prop) => {
      const el = document.getElementById(id);
      const on = (e) => { this[prop] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); };
      const off = () => { this[prop] = false; el.classList.remove('on'); };
      el.addEventListener('pointerdown', on);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, off);
    };
    hold('left', 'left'); hold('right', 'right');
    hold('gas', 'gas'); hold('brake', 'brake'); hold('hand', 'hand');

    // джойстик вместо кнопок ◀ ▶
    this.jx = 0; this.jy = 0;
    for (const id of ['left', 'right']) document.getElementById(id).style.display = 'none';
    const base = document.createElement('div'), knob = document.createElement('div');
    base.style.cssText = 'width:140px;height:140px;border-radius:50%;background:rgba(15,18,24,.45);border:2px solid rgba(255,255,255,.3);position:relative;pointer-events:auto;touch-action:none';
    knob.style.cssText = 'position:absolute;left:40px;top:40px;width:60px;height:60px;border-radius:50%;background:rgba(255,255,255,.75);pointer-events:none';
    base.appendChild(knob); document.getElementById('steer').appendChild(base);
    let pid = null;
    const move = (e) => {
      if (e.pointerId !== pid) return;
      const r = base.getBoundingClientRect();
      let x = (e.clientX - r.left - 70) / 55, y = (e.clientY - r.top - 70) / 55;
      const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l;
      this.jx = x; this.jy = -y;
      knob.style.transform = `translate(${x * 45}px,${y * 45}px)`;
    };
    this.stickReset = () => { pid = null; this.jx = this.jy = 0; knob.style.transform = ''; };
    base.addEventListener('pointerdown', (e) => { pid = e.pointerId; base.setPointerCapture(pid); move(e); e.preventDefault(); });
    base.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) base.addEventListener(t, this.stickReset);

    addEventListener('keydown', (e) => this.keys.add(e.code));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Сбросить всё (например, при открытии меню), чтобы машина не ехала сама. */
  release() {
    this.left = this.right = this.gas = this.brake = this.hand = false;
    this.steer = 0; this.keys.clear(); this.stickReset();
    for (const id of ['left', 'right', 'gas', 'brake', 'hand']) document.getElementById(id).classList.remove('on');
  }

  poll(dt = 0.016) {
    const k = this.keys;
    const kl = this.left || k.has('ArrowLeft') || k.has('KeyA'), kr = this.right || k.has('ArrowRight') || k.has('KeyD');
    const dir = (kr ? 1 : 0) - (kl ? 1 : 0);
    // нарастание ~0.4 с до упора, быстрая смена стороны, возврат в центр ~0.15 с
    const crossing = dir !== 0 && this.steer !== 0 && Math.sign(dir) !== Math.sign(this.steer);
    const rate = dir === 0 ? 6.5 : crossing ? 8 : 2.6;
    const goal = dir || (Math.abs(this.jx) > 0.12 ? this.jx : 0), step = rate * dt;
    this.steer += Math.abs(goal - this.steer) <= step ? goal - this.steer : Math.sign(goal - this.steer) * step;
    return {
      steer: this.steer,
      x: dir || this.jx,
      y: k.has('ArrowUp') || k.has('KeyW') ? 1 : k.has('ArrowDown') || k.has('KeyS') ? -1 : this.jy,
      shift: k.has('ShiftLeft'),
      gas: this.gas || k.has('ArrowUp') || k.has('KeyW'),
      brake: this.brake || k.has('ArrowDown') || k.has('KeyS'),
      hand: this.hand || k.has('Space'),
    };
  }
}
