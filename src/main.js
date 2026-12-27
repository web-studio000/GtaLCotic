import { ASSETS_MANIFEST, applyManifestPaths } from './assets_manifest.js';
import { checkPacks } from './pack_checker.js';
import { CONFIG } from './config.js';
import { Debug } from './debug.js';
import { createRenderer } from './renderer.js';
import { Assets } from './assets.js';
import { Culler } from './culler.js';
import { Input } from './input.js';
import { buildReport, initNamesUI } from './names-report.js';
import { Colliders } from './colliders.js';
import { createCarVisual } from './car-visual.js';
import { Car } from './car.js';
import { DriftFx } from './drift-fx.js';
import { CarAudio } from './audio.js';
import { CameraRig } from './camera-rig.js';
import { buildCity } from './city.js';
import { Minimap } from './minimap.js';
import { createSto, applyTuning } from './sto.js';
import { createRamp } from './ramp.js';
import { disposeCar, collectBody, paintCar } from './paint.js';
import { autoResolution } from './perf.js';
import { createNpcSystem } from './npcSystem.js';
import { createDealershipUI } from './dealershipUI.js';
import { createClothingShopUI } from './clothingShopUI.js';
import { economy } from './playerEconomy.js';
import { createPlayerFoot } from './playerFoot.js';
import { createGameMenu } from './gameMenu.js';

import { garage } from './garage.js';
import { createUi } from './ui.js';

const dbg = new Debug();

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); } catch (_) { /* приватный режим — не страшно */ } },
};

async function boot() {
  const { renderer, scene, camera, sun } = createRenderer(document.getElementById('c'));

  const assets = new Assets(dbg);
  const bar = document.getElementById('bar');
  for (const k of ['b_bank', 'b_hospital', 'truck_yard', 'parking_set', 'gas_pack', 'pier_pack', 'b_salon', 'b_skin']) CONFIG.files[k] = CONFIG.files[k] || k;
  applyManifestPaths(CONFIG.files);   // реальные пути из манифеста
  await assets.loadAll((p) => { bar.style.width = `${Math.round(p * 100)}%`; });

  const colliders = new Colliders(CONFIG.world.tile);
  const culler = new Culler(CONFIG.render.cullDistance);
  const world = buildCity({ scene, assets, colliders, culler, log: dbg });
  checkPacks({ assets, scene, config: CONFIG, manifest: ASSETS_MANIFEST, show: true });
  createRamp(scene);

  const input = new Input();
  const rig = new CameraRig(camera);
  const minimap = new Minimap(document.getElementById('map'), world.map);
  addEventListener('resize', () => minimap.resize());

  // ---------- машина (можно менять на ходу из меню) ----------
  let car = null, foot = null;
  const fx = new DriftFx(scene);
  const audio = new CarAudio();
  function selectCar(key, pose) {
    foot?.reset();
    if (!CONFIG.cars[key]) key = CONFIG.playerCar;
    if (car) { scene.remove(car.visual.root); disposeCar(car.visual); }
    const visual = createCarVisual(assets, key, dbg);
    scene.add(visual.root);
    car = new Car(visual, key);
    const p = pose || world.spawn;
    car.setPose(p.x, p.z, p.heading, p.heightAt || world.heightAt);
    applyTuning(car);
    if (economy.paint(key)) paintCar(collectBody(visual, CONFIG.cars[key]), economy.paint(key));
    visual.root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = !o.material.isMeshBasicMaterial;   // плоское пятно под машиной тень не отбрасывает
    });
    rig.setCar(visual, car.P.maxSpeed);
    rig.update(1, car, colliders);
    fx.cut();
    garage.current = key;
  }
  selectCar(garage.current);

  // ---------- пешеходы ----------
  const npcs = createNpcSystem({ scene, camera, world, colliders, audio, getCar: () => (foot?.active ? foot.proxy : car) });

  // ---------- магазины ----------
  const shopCtx = { renderer, scene, world, assets, log: dbg, getCar: () => car, getPos: () => (foot?.active ? foot.body : car.body), getKey: () => garage.current,
    selectCar: (key, p) => { selectCar(key, { ...p, heightAt: world.heightAt }); culler.updateAll(p.x, p.z); } };
  const shops = [createDealershipUI(shopCtx), createClothingShopUI(shopCtx)];

  // ---------- дальность прорисовки ----------
  let drawDist = Number(store.get('jita_dd', CONFIG.defaultDrawDistance)) || CONFIG.defaultDrawDistance;
  function applyDistance(d) {
    d = Math.min(d, 200);
    drawDist = d;
    scene.fog.near = d * 0.4; scene.fog.far = d;
    camera.far = 250; camera.updateProjectionMatrix();
    culler.dist = d + 5;
    culler.updateAll(car.body.x, car.body.z);
    store.set('jita_dd', d);
  }
  applyDistance(drawDist);

  // ---------- камера ----------
  const camBtn = document.getElementById('camBtn');
  const showCam = () => { camBtn.textContent = `🎥 ${rig.label}`; };
  const nextCam = () => { if (document.getElementById('ui').hidden) return; rig.setMode(rig.mode + 1); store.set('jita_cam', rig.mode); showCam(); rig.update(1, car, colliders); };
  rig.setMode(Number(store.get('jita_cam', 0)) || 0); showCam();
  camBtn.addEventListener('click', nextCam);
  addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat) nextCam(); });

  // ---------- меню ----------
  const menu = document.getElementById('menu'), namesEl = document.getElementById('names');
  const ddGrid = document.getElementById('ddGrid'), ddInfo = document.getElementById('ddInfo');
  const ddBtns = [];
  for (const o of CONFIG.drawDistances) {
    const b = document.createElement('button');
    b.className = 'opt';
    b.innerHTML = `${o.label}<small>${o.d} м</small>`;
    b.addEventListener('click', () => { applyDistance(o.d); markDist(); });
    ddGrid.appendChild(b); ddBtns.push([o.d, b]);
  }
  const markDist = () => {
    ddBtns.forEach(([d, b]) => b.classList.toggle('sel', d === drawDist));
    ddInfo.textContent = `Сейчас: ${Math.round(drawDist)} м. Больше — дальше видно, но тяжелее для телефона.`;
  };
  markDist();

  // ---------- качество графики ----------
  const gfxGrid = document.getElementById('gfxGrid'), gfxBtns = [];
  let gfx = CONFIG.graphics[store.get('jita_gfx', 'medium')] ? store.get('jita_gfx', 'medium') : 'medium';
  const adapt = autoResolution(renderer, () => CONFIG.graphics[gfx].ratio);
  function applyGraphics(key) {
    gfx = key;
    const q = CONFIG.graphics[key];
    sun.castShadow = q.shadow > 0;
    if (q.shadow && sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.mapSize.set(q.shadow, q.shadow);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    adapt.reset();
    gfxBtns.forEach(([k, b]) => b.classList.toggle('sel', k === key));
    store.set('jita_gfx', key);
  }
  for (const [key, q] of Object.entries(CONFIG.graphics)) {
    const b = document.createElement('button');
    b.className = 'opt'; b.textContent = q.label;
    b.addEventListener('click', () => { applyGraphics(key); applyDistance(q.d); markDist(); });
    gfxGrid.appendChild(b); gfxBtns.push([key, b]);
  }
  applyGraphics(gfx);

  const names = initNamesUI(() => buildReport(assets, dbg.plain), { open: false });
  const openMenu = () => { input.release(); menu.hidden = false; };
  const closeMenu = () => { menu.hidden = true; };
  document.getElementById('menuBtn').addEventListener('click', () => gameMenu.open());
  document.getElementById('menuPlay').addEventListener('click', closeMenu);
  document.getElementById('menuNames').addEventListener('click', () => { closeMenu(); names.show(); });
  document.getElementById('namesClose').addEventListener('click', openMenu);
  const sto = createSto({
    scene, camera, world, assets, selectCar,
    getCar: () => car,
    onOpen: () => { input.release(); audio.mute(); fx.cut(); },
    onClose: () => { input.release(); rig.setCar(car.visual, car.P.maxSpeed); rig.update(1, car, colliders); },
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyE') sto.open();
    if (e.code !== 'Escape') return;
    if (sto.active) sto.close(); else (menu.hidden ? openMenu : closeMenu)();
  });

  const teleport = (p) => {
    foot?.reset();
    input.release(); fx.cut();
    car.setPose(p.x, p.z, p.heading, world.heightAt);
    culler.updateAll(p.x, p.z);
    rig.update(1, car, colliders);
  };
  const ui = createUi({
    scene, world, assets, renderer, teleport, getCar: () => car,
    selectCar: (key, p) => selectCar(key, { ...p, heightAt: world.heightAt }),
    onPause: () => { input.release(); audio.mute(); fx.cut(); },
  });

  // ---------- пеший режим и игровое меню ----------
  foot = createPlayerFoot({ scene, camera, world, colliders, getCar: () => car,
    onChange: (on) => { input.release(); fx.cut(); if (!on) { rig.setCar(car.visual, car.P.maxSpeed); rig.update(1, car, colliders); } } });
  const gameMenu = createGameMenu({
    onSettings: openMenu,
    onPause: () => { input.release(); audio.mute(); fx.cut(); },
    onSpawnCar: (key) => {          // подаём машину рядом с игроком
      const b = foot.active ? foot.body : car.body;
      const p = { x: b.x + Math.cos(b.heading) * 3, z: b.z - Math.sin(b.heading) * 3, heading: b.heading };
      selectCar(key, { ...p, heightAt: world.heightAt });
    },
  });

  document.getElementById('loading').remove();
  openMenu();                                   // при запуске — меню настроек

  const speedEl = document.getElementById('speed');
  let last = performance.now(), hudT = 0;

  let frame = 0;

  renderer.setAnimationLoop((now) => {
    adapt((now - last) / 1000);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const shop = shops.find((s) => s.active);
    const paused = !menu.hidden || !namesEl.hidden || sto.active || ui.paused || !!shop || gameMenu.active;
    for (const s of shops) s.update(dt, paused);

    if (!paused) {
      const inp = input.poll(dt);
      if (foot.active) foot.update(dt, inp);
      else car.update(dt, inp, colliders, world.heightAt);
      npcs.update(dt);
      fx.update(dt, car);
      if (foot.active) audio.mute(); else audio.update(car, inp);
    } else audio.mute();
    if (foot.active) foot.camera(dt);
    else if (!sto.active) rig.update(dt, car, colliders);
    foot.hud(paused);
    const me = foot.active ? foot.body : car.body;
    sto.update(dt);
    ui.update(dt, sto.active || !menu.hidden);
    if (foot.active) document.getElementById('stoEnter').hidden = true;
    culler.update(me.x, me.z);
    sun.position.set(me.x - 14, car.y + 15, me.z + 10);
    sun.target.position.set(me.x, car.y, me.z);
    if (frame++ % 3 === 0) minimap.draw(me.x, me.z, me.heading);

    hudT += dt;
    if (hudT > 0.1) {
      hudT = 0;
      speedEl.textContent = foot.active ? 'Пешком' : `${Math.round(Math.abs(car.body.vf) * 3.6)} км/ч${car.body.drifting ? ' · ДРИФТ' : ''}`;
    }

    if (shop) shop.render(dt);
    else if (!ui.render(dt)) renderer.render(scene, camera);
    dbg.frame(dt, renderer);
  });
}

boot().catch((e) => dbg.error('boot: ' + (e && e.message ? e.message : e)));
