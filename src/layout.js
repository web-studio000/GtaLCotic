import { CONFIG } from './config.js';

const W = CONFIG.world;
export const N = W.blocks;                         // 12
export const HALF = (W.block * N) / 2;             // 480
export const lineCoord = (k) => -HALF + k * W.block;          // оси улиц, k = 0..12
export const blockCenter = (i) => -HALF + W.block * i + W.block / 2; // центры кварталов, i = 0..11

// Промзона на юго-западе: кварталы 2×2 (i 0–1, j 9–10) без внутренних улиц
export const PROM = { x0: -480, z0: 240, x1: -320, z1: 400 };
export const inProm = (x, z) => x > PROM.x0 && x < PROM.x1 && z > PROM.z0 && z < PROM.z1;

// Районы по сетке кварталов (i — запад→восток, j — север→юг; юг = море)
export function zoneOf(i, j) {
  if (i >= 3 && i <= 8 && j >= 1 && j <= 6) return 'center';
  if (j >= 7) return i <= 5 ? 'industrial' : 'suburb';
  return 'residential';
}

export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
