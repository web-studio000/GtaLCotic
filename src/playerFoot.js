// Пеший режим: выход из машины, ходьба, камера, посадка обратно.
import * as THREE from 'three';
import { loadModel, el } from './dealershipUI.js';
import { economy } from './playerEconomy.js';

const WALK = 2.6, RUN = 5.8, TRANS = 0.6;

export function createPlayerFoot({ scene, camera, world, colliders, getCar, onChange }) {
  const body = { x: 0, z: 0, heading: 0, vx: 0, vz: 0, vf: 0, vl: 0, yawRate: 0, foot: true };
  const proxy = { body, visual: { size: { x: 0.5, z: 0.5 } }, air: false };
  const root = new THREE.Group(), model = new THREE.Group();
  root.add(model); root.visible = false; scene.add(root);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.position.y = 0.02; root.add(shadow);

  let mixer = null, acts = {}, cur = null, trans = null, phase = 0, req = 0;
  const camPos = new THREE.Vector3(), goal = new THREE.Vector3();

  async function dress(id) {
    const n = ++req, own = id.startsWith('skin_');
    try {
      const g = await loadModel(own ? id : 'npc_pack');
      if (n !== req) return;
      const obj = (own ? g.scene : g.scene.getObjectByName(id)).clone(true);
      obj.position.set(0, 0, 0);
      const box = new THREE.Box3().setFromObject(obj), s = 1.75 / (box.max.y - box.min.y);
      model.clear(); model.add(obj); model.scale.setScalar(s); model.position.y = -box.min.y * s;
      mixer = own ? null : new THREE.AnimationMixer(obj);
      acts = {}; cur = null;
      for (const k of ['idle', 'walk', 'run']) {
        const c = g.animations.find((a) => a.name === `${id}|${k}`);
        if (c && mixer) acts[k] = mixer.clipAction(c);
      }
      play('idle');
    } catch (e) { console.warn('персонаж не загрузился', id, e); }
  }
  dress(economy.skin);
  addEventListener('skinchange', (e) => dress(e.detail));

  function play(k) {
    const a = acts[k];
    if (!a || cur === a) return;
    a.reset().fadeIn(0.2).play();
    if (cur) cur.fadeOut(0.2);
    cur = a;
  }

  const btn = el('button', 'act', '', document.body);
  btn.style.cssText = 'top:30%;bottom:auto;left:auto;right:84px;transform:none';
  btn.hidden = true;

  // дверь водителя (слева по ходу) и середина кузова
  function door() {
    const car = getCar(), b = car.body, w = car.visual.size.x / 2 + 0.7;
    return { x: b.x + Math.cos(b.heading) * w, z: b.z - Math.sin(b.heading) * w, cx: b.x, cz: b.z };
  }

  let run = false, jump = false, hop = 0, vy = 0, camYaw = 0;
  const mk = (text, bottom) => {
    const b = el('button', 'act', text, document.getElementById('ui'));
    b.style.cssText = `top:auto;left:auto;transform:none;right:4vw;bottom:${bottom};width:96px;height:96px;border-radius:50%;pointer-events:auto`;
    b.hidden = true; return b;
  };
  const runBtn = mk('🏃 Бег', '6vh'), jumpBtn = mk('⤴ Прыжок', 'calc(6vh + 108px)');
  runBtn.addEventListener('pointerdown', (e) => { run = true; runBtn.setPointerCapture(e.pointerId); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) runBtn.addEventListener(t, () => { run = false; });
  jumpBtn.addEventListener('pointerdown', () => { jump = true; });

  function setMode(on) {
    api.active = on;
    root.visible = on;
    document.getElementById('btns').style.display = on ? 'none' : '';
    runBtn.hidden = jumpBtn.hidden = !on;
    run = jump = false; hop = vy = 0;
    const horn = document.getElementById('hornBtn');
    if (horn) horn.hidden = on;
    onChange(on);
  }

  function toggle() {
    if (trans) return;
    const car = getCar(), b = car.body;
    if (!api.active) {
      if (Math.hypot(b.vx, b.vz) > 1.5 || car.air) return;
      Object.assign(b, { vx: 0, vz: 0, vf: 0, vl: 0, yawRate: 0 });
      const d = door();
      body.heading = camYaw = b.heading;
      body.x = d.cx; body.z = d.cz;
      setMode(true);
      camPos.copy(camera.position);
      trans = { t: 0, from: [d.cx, d.cz], to: [d.x, d.z], out: true };
    } else {
      const d = door();
      if (Math.hypot(body.x - d.cx, body.z - d.cz) > 4) return;
      body.heading = Math.atan2(d.cx - body.x, d.cz - body.z);
      trans = { t: 0, from: [body.x, body.z], to: [d.cx, d.cz], out: false };
    }
  }
  btn.addEventListener('click', toggle);
  addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && !btn.hidden) toggle(); });

  const api = {
    active: false, body, proxy,
    reset() { trans = null; if (api.active) setMode(false); },
    hud(paused) {
      const car = getCar(), b = car.body;
      const can = api.active ? Math.hypot(body.x - b.x, body.z - b.z) < 4 : Math.hypot(b.vx, b.vz) < 1.5 && !car.air;
      btn.hidden = paused || !!trans || !can;
      btn.textContent = api.active ? '🚘 Сесть в машину' : '🚶 Выйти';
    },
    update(dt, inp) {
      let move = 0;
      if (trans) {
        trans.t += dt;
        const k = Math.min(1, trans.t / TRANS), s = k * k * (3 - 2 * k);
        body.x = trans.from[0] + (trans.to[0] - trans.from[0]) * s;
        body.z = trans.from[1] + (trans.to[1] - trans.from[1]) * s;
        root.scale.setScalar(0.7 + 0.3 * (trans.out ? s : 1 - s));   // «ныряет» в салон
        move = 1;
        if (k >= 1) {
          const out = trans.out;
          trans = null; root.scale.setScalar(1);
          if (!out) { setMode(false); return; }
        }
      } else {
        // движение относительно камеры
        const tilt = Math.min(1, Math.hypot(inp.x, inp.y));
        move = tilt > 0.15 ? tilt : 0;
        const fast = run || inp.shift;
        if (move) {
          const want = camYaw + Math.atan2(-inp.x, inp.y);
          body.heading += Math.atan2(Math.sin(want - body.heading), Math.cos(want - body.heading)) * Math.min(1, dt * 12);
          const v = (fast ? RUN : WALK) * move * dt;
          body.x += Math.sin(body.heading) * v;
          body.z += Math.cos(body.heading) * v;
          if (inp.y > -0.5) camYaw -= inp.x * 2.2 * dt;
        }
        if ((jump || inp.hand) && hop === 0) vy = 4.6;
        jump = false;
        if (vy || hop) {
          hop += vy * dt; vy -= 13 * dt;
          if (hop <= 0) hop = vy = 0;
        }
        colliders.resolve(body, { offsets: [0], radius: 0.35 }, 0);
        // не проходим сквозь свою машину
        const car = getCar(), c = car.body, fx = Math.sin(c.heading), fz = Math.cos(c.heading);
        const dx = body.x - c.x, dz = body.z - c.z, side = dx * fz - dz * fx;
        const hw = car.visual.size.x / 2 + 0.3;
        if (Math.abs(dx * fx + dz * fz) < car.visual.size.z / 2 + 0.2 && Math.abs(side) < hw) {
          const push = (Math.sign(side) || 1) * (hw - Math.abs(side));
          body.x += fz * push; body.z -= fx * push;
        }
      }
      play(move ? ((run || inp.shift) && acts.run ? 'run' : 'walk') : 'idle');
      if (mixer) mixer.update(dt);
      else {
        phase += dt * 11 * Math.abs(move);
        model.rotation.z = move ? Math.sin(phase) * 0.05 : 0;
      }
      root.position.set(body.x, world.heightAt(body.x, body.z) + hop, body.z);
      root.rotation.y = body.heading;
    },
    camera(dt) {
      const y = world.heightAt(body.x, body.z);
      const gx = body.x - Math.sin(camYaw) * 5, gz = body.z - Math.cos(camYaw) * 5;
      const k = colliders.sightLimit(body.x, body.z, gx, gz);
      goal.set(body.x + (gx - body.x) * k, y + 2.6, body.z + (gz - body.z) * k);
      camPos.lerp(goal, Math.min(1, dt * 7));
      camera.position.copy(camPos);
      camera.lookAt(body.x, y + 1.3, body.z);
      if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); }
    },
  };
  return api;
}
