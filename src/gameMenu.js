// Игровое меню: персонаж, гараж, оружие (заготовка), настройки. Без backdrop-filter.
import { el } from './dealershipUI.js';
import { economy, usd } from './playerEconomy.js';
import { CONFIG } from './config.js';

const CSS = `.gm{position:fixed;inset:0;z-index:25;display:flex;background:rgba(8,10,14,.6);color:#fff;font:14px system-ui;animation:gmf .2s}
.gm[hidden]{display:none}
@keyframes gmf{from{opacity:0}}
@keyframes gms{from{transform:translateX(-100%)}}
@keyframes gmc{from{transform:translateY(16px);opacity:0}}
.gm nav{width:190px;box-sizing:border-box;padding:12px;display:flex;flex-direction:column;gap:6px;overflow:auto;background:rgba(15,18,24,.96);border-right:1px solid rgba(255,255,255,.12);animation:gms .3s cubic-bezier(.2,.8,.2,1)}
.gm button{font:600 14px system-ui;color:#fff;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:11px;text-align:left;transition:transform .15s,background .15s}
.gm button:active{transform:scale(.95)}
.gm nav button.sel{background:linear-gradient(90deg,#1676b8,#14a3a0);transform:translateX(6px)}
.gm main{flex:1;overflow:auto;padding:16px}
.gm h2{margin:0 0 12px}
.gm .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}
.gm .card{min-height:92px;background:rgba(15,18,24,.92);animation:gmc .35s both}
.gm .card b{display:block;font-size:30px}
.gm .card small{display:block;opacity:.65}
.gm .card.sel{border-color:#4fd1ff}
.gm .card:disabled{opacity:.5}`;

export function createGameMenu({ onSettings, onSpawnCar, onPause }) {
  el('style', '', CSS, document.head);
  const root = el('div', 'gm', '', document.body), nav = el('nav', '', '', root), main = el('main', '', '', root);
  root.hidden = true;
  const money = el('b', '', '', nav);

  function card(grid, i, icon, title, note) {
    const c = el('button', 'card', '', grid);
    c.style.animationDelay = `${i * 45}ms`;
    el('b', '', icon, c); el('span', '', title, c); el('small', '', note, c);
    return c;
  }
  const pages = {
    'Персонаж': (g) => {
      card(g, 0, '👤', 'Баланс', usd(economy.money));
      card(g, 1, '👕', 'Текущий образ', economy.skin.replace(/^(NPC_|skin_)/, '').replace(/_/g, ' '));
      card(g, 2, '🚶', 'Управление', 'F или кнопка: выйти и сесть');
    },
    'Гараж': (g) => {
      Object.keys(CONFIG.cars).filter((k) => economy.owns('cars', k)).forEach((k, i) => {
        card(g, i, '🚗', CONFIG.cars[k].name, 'Подать сюда').addEventListener('click', () => { close(); onSpawnCar(k); });
      });
    },
    'Оружие': (g) => {
      [['✊', 'Кулаки', 'Выбрано'], ['🔫', 'Пистолет', 'Скоро'], ['💥', 'Дробовик', 'Скоро'], ['⚔️', 'Автомат', 'Скоро'], ['🎯', 'Винтовка', 'Скоро']]
        .forEach(([icon, name, note], i) => {
          const c = card(g, i, icon, name, note);
          c.disabled = i > 0; c.classList.toggle('sel', i === 0);
        });
    },
  };

  const tabs = Object.keys(pages).map((name) => {
    const b = el('button', '', name, nav);
    b.addEventListener('click', () => show(name));
    return b;
  });
  el('button', '', '⚙ Настройки', nav).addEventListener('click', () => { close(); onSettings(); });
  el('button', '', '▶ Играть', nav).addEventListener('click', () => close());

  function show(name) {
    money.textContent = usd(economy.money);
    tabs.forEach((b) => b.classList.toggle('sel', b.textContent === name));
    main.textContent = '';
    el('h2', '', name, main);
    pages[name](el('div', 'grid', '', main));
  }
  function close() { root.hidden = true; }
  return {
    get active() { return !root.hidden; },
    open() { onPause(); root.hidden = false; show('Персонаж'); },
    close,
  };
}
