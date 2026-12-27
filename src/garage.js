// Единый реестр машин и прогресс игрока (localStorage).
import { CONFIG } from './config.js';

export const DEV_MODE = true;   // стартовое значение; дальше переключается кнопкой DEV и запоминается
const KEY = 'jita_save';
const STARTER = CONFIG.playerCar;
const PRICES = { car_m6: 65000, car_m4: 90000, car_aston: 150000, car_porsche: 120000, car_raptor: 80000,
  car_bmw4: 55000, car_silverado: 45000, car_golf7: 28000, car_scania: 130000 };
const SPECIAL = ['car_police1', 'car_police2', 'car_ambulance', 'car_ambulance2'];   // не продаются

export const REGISTRY = Object.fromEntries(Object.entries(CONFIG.cars).map(([id, c]) => [id, {
  id, name: c.name, info: c.info, special: SPECIAL.includes(id),
  price: PRICES[id] || Math.round(c.phys.maxSpeed * c.phys.accel * 2.5) * 100 / 10,
  path: CONFIG.files[c.file || id],
}]));

let s = {};
try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) {}
const state = {
  money: Number.isFinite(s.money) ? s.money : 100000,
  owned: [...new Set([STARTER, ...(s.owned || [])])].filter((id) => REGISTRY[id]),
  current: REGISTRY[s.current] ? s.current : STARTER,
  dev: typeof s.dev === 'boolean' ? s.dev : DEV_MODE,
  parts: s.parts || {},
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} };

export const garage = {
  get money() { return state.money; },
  get dev() { return state.dev; },
  set dev(v) { state.dev = !!v; save(); },
  get current() { return this.has(state.current) ? state.current : state.owned[0]; },
  set current(id) { state.current = id; save(); },
  has: (id) => state.dev || state.owned.includes(id),
  add(n) { state.money += n; save(); },
  pay(n) {
    if (state.dev) return true;
    if (state.money < n) return false;
    state.money -= n; save(); return true;
  },
  buy(id) {
    const c = REGISTRY[id];
    if (!c || c.special || state.owned.includes(id) || !this.pay(c.price)) return false;
    state.owned.push(id); save(); return true;
  },
  // деталь тюнинга оплачивается один раз на машину
  unlock(car, part, value, price) {
    if (!value || state.dev) return true;
    const k = `${car}:${part}:${value}`;
    if (state.parts[k]) return true;
    if (!this.pay(price)) return false;
    state.parts[k] = 1; save(); return true;
  },
};
