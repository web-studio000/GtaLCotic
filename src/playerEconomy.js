// Деньги и инвентарь игрока (localStorage).
const KEY = 'jita_economy';
const data = { money: 60000, cars: ['car_aston'], skins: ['NPC_Citizen_Casual1'], skin: 'NPC_Citizen_Casual1', paint: {} };
try { Object.assign(data, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (_) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {} };
export const usd = (n) => '$' + n.toLocaleString('en-US');
export const economy = {
  get money() { return data.money; },
  get skin() { return data.skin; },
  owns: (type, id) => data[type].includes(id),
  buy(type, id, price) {
    if (data[type].includes(id)) return true;
    if (data.money < price) return false;
    data.money -= price; data[type].push(id); save(); return true;
  },
  earn(n) { data.money += n; save(); },
  wear(id) { data.skin = id; save(); dispatchEvent(new CustomEvent('skinchange', { detail: id })); },
  paint: (id) => data.paint[id],
  setPaint(id, hex) { data.paint[id] = hex; save(); },
};
