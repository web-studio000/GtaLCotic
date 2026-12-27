// Магазин одежды: примерочная внутри интерьера.
import * as THREE from 'three';
import { createStage, loadModel, el } from './dealershipUI.js';
import { economy, usd } from './playerEconomy.js';

// [id, название, категория, цена, файл]
const LOOKS = [
  ['NPC_Citizen_Casual1', 'Городской кэжуал', 'Повседневное', 0],
  ['NPC_Citizen_Casual2', 'Вечерняя прогулка', 'Повседневное', 450],
  ['NPC_Citizen_Female1', 'Сити-стиль', 'Повседневное', 600],
  ['NPC_Citizen_Female2', 'Яркий день', 'Повседневное', 750],
  ['NPC_Citizen_Sport', 'Спортивный', 'Спорт', 900],
  ['NPC_Beach_Male', 'Пляжный (муж.)', 'Пляж', 250],
  ['NPC_Beach_Female', 'Пляжный (жен.)', 'Пляж', 300],
  ['skin_custom', 'Авторский образ', 'Особые', 4500, 'skin_custom'],
  ['skin_gorilla', 'Горилла', 'Особые', 12000, 'skin_gorilla'],
];

export function createClothingShopUI(ctx) {
  let id = economy.skin, cat = 'Все', model = null, mixer = null, req = 0;
  const stage = createStage({ ...ctx, placeKey: 'b_skin', interior: 'int_skin', label: '👕 Войти в магазин',
    radius: 3.2, eye: 1.4, lookY: 0.95, onOpen: () => show(id) });
  const ui = stage.panel;
  const money = el('b', '', '', ui), tabs = el('div', 'row', '', ui), list = el('div', 'list', '', ui), btns = el('div', 'row', '', ui);
  for (const c of ['Все', 'Повседневное', 'Спорт', 'Пляж', 'Особые']) {
    el('button', '', c, tabs).addEventListener('click', () => { cat = c; refresh(); });
  }
  const items = LOOKS.map(([k]) => {
    const b = el('button', 'item', '', list);
    b.addEventListener('click', () => show(k));
    return b;
  });
  const buy = el('button', 'go', 'Купить', btns), wear = el('button', '', 'Надеть', btns);
  el('button', '', 'Выйти', btns).addEventListener('click', () => stage.close());
  const look = () => LOOKS.find((l) => l[0] === id);

  function refresh(note) {
    money.textContent = note || `Баланс: ${usd(economy.money)}`;
    LOOKS.forEach(([k, name, c, price], i) => {
      const state = economy.skin === k ? 'Надето' : economy.owns('skins', k) ? 'В гардеробе' : `Купить ${usd(price)}`;
      items[i].textContent = `${name} · ${state}`;
      items[i].hidden = cat !== 'Все' && cat !== c;
      items[i].style.display = items[i].hidden ? 'none' : '';
      items[i].classList.toggle('sel', k === id);
    });
    buy.disabled = economy.owns('skins', id);
    wear.disabled = !buy.disabled;
    buy.style.opacity = buy.disabled ? 0.4 : 1;
    wear.style.opacity = wear.disabled ? 0.4 : 1;
  }

  async function show(k) {
    id = k; refresh();
    const n = ++req, file = look()[4];
    const g = await loadModel(file || 'npc_pack');
    if (n !== req) return;                    // уже выбрали другой
    const obj = (file ? g.scene : g.scene.getObjectByName(k)).clone(true);
    obj.position.set(0, 0, 0);
    const box = new THREE.Box3().setFromObject(obj);
    const s = 1.75 / (box.max.y - box.min.y);
    const holder = new THREE.Group();
    holder.add(obj); holder.scale.setScalar(s);
    holder.position.copy(stage.spot);
    holder.position.y -= box.min.y * s;
    if (model) stage.room.remove(model);
    model = holder; stage.room.add(model);
    const clip = g.animations.find((a) => a.name === `${k}|idle`);
    mixer = clip ? new THREE.AnimationMixer(obj) : null;
    if (mixer) mixer.clipAction(clip).play();
  }

  buy.addEventListener('click', () => refresh(economy.buy('skins', id, look()[3]) ? '' : 'Не хватает денег'));
  wear.addEventListener('click', () => { economy.wear(id); refresh(); });
  stage.onEnter(() => stage.open());
  const render = stage.render;
  stage.render = (dt) => { if (mixer) mixer.update(dt); render(dt); };
  return stage;
}
