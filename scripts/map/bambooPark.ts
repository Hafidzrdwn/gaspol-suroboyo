import type { TreeKind } from '../../src/world/treeKinds';
import { BAMBOO_AT } from './bambooMonument';
import { distance, hash01, insideRings } from './geometry';
import type { RoadIndex } from './junctions';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside } from './roadLine';
import type { FlatArea } from './water';

const NAME = 'Taman Ade Irma Suryani Nasution';
/** Arah pulau, sejajar kedua jalurnya. */
const AXIS = 1.2;
/** Perdu sepanjang 1,6 m yang bersambung jadi pagar tanaman. */
const GRID = { alongM: 1.6, acrossM: 1.55 } as const;
const HEDGE_ROWS = { every: 3, planted: 2 } as const;
/** Pulau monumen di antara dua jalur. Di luar jarak ini taman kembali jadi pohon tua yang rapat. */
const ISLAND_M = 46;
/** Sekeliling alas dibiarkan terbuka supaya monumennya terlihat dari jalan. */
const OPEN_M = 6.2;
const LOW_ONLY_M = 13;
/** Tanaman mulai di balik trotoar yang selebar 2,6 m. */
const KERB = { leastM: 3, bedM: 5.2, searchM: 12 } as const;
/** Palem kipas besar di foto kira-kira setinggi 5 m, jauh lebih besar daripada yang di trotoar. */
const FAN_PALM_SCALE = 2.3;
/** Cemara pangkas berbentuk kerucut setinggi orang. */
const TOPIARY_SCALE = 0.27;
const LAMP = { chance: 0.05, apartM: 9 } as const;

interface Plant {
  kind: TreeKind;
  chance: number;
  scale?: number;
}

/** Peluang tiap tanaman di satu petak. Di pulau, barisan perdu berselang dengan palem dan cemara pangkas. */
const ISLAND: readonly Plant[] = [
  { kind: 'fanPalm', chance: 0.08, scale: FAN_PALM_SCALE },
  { kind: 'palm', chance: 0.03 },
  { kind: 'columnTree', chance: 0.1, scale: TOPIARY_SCALE },
];
const HEDGE: readonly Plant[] = [{ kind: 'shrub', chance: 0.9 }];
const GROVE: readonly Plant[] = [
  { kind: 'rainTree', chance: 0.05 },
  { kind: 'shadeTree', chance: 0.03 },
  { kind: 'fanPalm', chance: 0.008, scale: FAN_PALM_SCALE },
];

export const isBambooPark = ({ name }: FlatArea) => name === NAME;

/** Di dalam jarak ini tidak ada pohon jalan atau papan iklan yang menutupi monumen. */
export const hidesBamboo = (p: Point, withinM: number) => distance(p, BAMBOO_AT) < withinM;

/** Benar di dalam taman dan di trotoarnya, yang tidak berpagar. */
export const isAtBambooPark = (p: Point, parks: readonly FlatArea[]) =>
  parks.some((park) => isBambooPark(park) && insideRings(p, park.rings));

function pickPlant(plants: readonly Plant[], random: number): Plant | undefined {
  let left = random;
  return plants.find(({ chance }) => {
    left -= chance;
    return left < 0;
  });
}

function plantsAt(p: Point, row: number, roads: RoadIndex): readonly Plant[] {
  const fromRoad = roads.clearance(p, KERB.searchM);
  const away = distance(p, BAMBOO_AT);
  if (fromRoad < KERB.leastM || away < OPEN_M) return [];
  const isHedgeRow = row % HEDGE_ROWS.every < HEDGE_ROWS.planted;
  if (away < LOW_ONLY_M) return isHedgeRow ? HEDGE : [];
  if (away < ISLAND_M && fromRoad < KERB.searchM) return isHedgeRow ? HEDGE : ISLAND;
  return fromRoad < KERB.bedM ? HEDGE : GROVE;
}

/** Taman Bambu Runcing: barisan perdu, palem kipas, dan lampu taman di pulau tengah, pohon tua di kedua sisinya. */
export function addBambooPark({ rings, rect }: FlatArea, roads: RoadIndex, placer: PropPlacer): void {
  const lamps: Point[] = [];
  const reach = Math.hypot(rect.maxX - rect.minX, rect.maxY - rect.minY) / 2;
  const middle: Point = [(rect.minX + rect.maxX) / 2, (rect.minY + rect.maxY) / 2];
  const [columns, rows] = [Math.ceil(reach / GRID.alongM), Math.ceil(reach / GRID.acrossM)];
  for (let row = -rows; row <= rows; row++)
    for (let i = -columns; i <= columns; i++) {
      const random = (salt: number) => hash01((row + 300) * 997 + i, 800 + salt);
      const p = beside({ at: middle, heading: AXIS }, i * GRID.alongM, row * GRID.acrossM);
      if (!insideRings(p, rings)) continue;
      const plants = plantsAt(p, row + rows * HEDGE_ROWS.every, roads);
      const isLit = plants === ISLAND && random(3) < LAMP.chance;
      if (
        isLit &&
        lamps.every((lamp) => distance(lamp, p) > LAMP.apartM) &&
        placer.canStand(p, KERB.leastM)
      ) {
        placer.stand('gardenLamp', 0, p, 0);
        lamps.push(p);
        continue;
      }
      const plant = pickPlant(plants, random(4));
      if (plant) placer.plant(plant.kind, p, KERB.leastM, AXIS, plant.scale);
    }
}
