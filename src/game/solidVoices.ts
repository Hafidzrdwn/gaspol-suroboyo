import type { ClipName, Voice } from '../audio/soundPack';
import type { Struck } from '../sim/collide';
import type { SolidKind } from '../sim/solidRules';

const voice = (clip: ClipName, rate = 1): Voice => ({ clip, rate });

/** Bahan benda di pinggir jalan. Tiang yang lebih tinggi bergema lebih rendah. */
const VOICES: Record<SolidKind, Voice> = {
  rainTree: voice('tree', 0.85),
  shadeTree: voice('tree'),
  tabebuya: voice('tree', 1.1),
  columnTree: voice('tree', 1.05),
  palm: voice('tree', 0.95),
  fanPalm: voice('tree', 1.05),
  shrub: voice('tree', 1.3),
  streetLamp: voice('pole', 0.72),
  trafficLight: voice('pole', 0.85),
  gardenLamp: voice('pole', 0.98),
  roadSign: voice('pole', 1.2),
  signPole: voice('pole', 0.58),
  flag: voice('pole', 1.35),
  fence: voice('pole', 1.1),
  railing: voice('pole', 0.9),
  tent: voice('pole', 1.25),
  becak: voice('sheet', 1.15),
  parkedBike: voice('bikeCrash', 1.05),
  cone: voice('plastic', 1.25),
  bin: voice('plastic', 0.9),
  waterBarrier: voice('plastic', 0.72),
  flowerStall: voice('plastic', 1.1),
  bench: voice('wood', 1.05),
  cart: voice('wood', 0.92),
  flowerBoard: voice('wood', 1.2),
  planter: voice('stone', 1.15),
  bollard: voice('stone', 1.2),
  barrier: voice('stone', 0.88),
  parapet: voice('stone', 0.85),
  yardWall: voice('stone'),
  utilityPole: voice('stone', 0.92),
  tomb: voice('stone', 1.05),
};

const CLAY = voice('clay');
/** Bentuk yang bahannya lain dari jenisnya: pot tembikar dan drum, patok besi, bangku beton dan besi, pagar kayu. */
const BY_FORM: Partial<Record<SolidKind, Record<number, Voice>>> = {
  planter: { 1: voice('plastic', 0.8), 3: voice('plastic', 0.8), 5: CLAY, 6: CLAY, 7: voice('plastic') },
  bollard: { 1: voice('pole', 1.3) },
  bench: { 1: voice('stone'), 2: voice('pole', 1.25) },
  fence: { 4: voice('wood', 1.1), 5: voice('stone', 1.1) },
};
const WALL = voice('stone', 0.95);

export function voiceOf(struck: Exclude<Struck, null>): Voice {
  if (struck === 'wall') return WALL;
  return BY_FORM[struck.kind]?.[struck.form] ?? VOICES[struck.kind];
}
