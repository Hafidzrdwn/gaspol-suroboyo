import { artOf, BILLBOARDS } from '../../src/world/signArt';
import type { ChunkMeshes } from './chunkMeshes';
import type { FreeSpot } from './freeSpot';
import { distance, lerpPoint } from './geometry';
import type { RoadIndex } from './junctions';
import { BIG_ROADS } from './kerbside';
import { type OsmData, toPoints } from './osm';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside } from './roadLine';
import { Variety } from './variety';

const DECK_M = 5.5;
const HALF_TURN = Math.PI / 2;
/** Jembatan yang tidak melintasi jalan selebar ini biasanya menyeberangi sungai. */
const MIN_ROAD_M = 7;
const END = { searchM: 9, wallM: 0.9, roadM: 1.9, insetM: 0.9 } as const;
const STAIRS = { fromM: 0.9, runM: 8.6, wallM: 0.8, roadM: 0.8, checkEveryM: 1.4 } as const;
const PILLAR = { insetM: 0.35, scale: 0.9 } as const;
/** Tiang tengah tangga, lalu bagian bawahnya yang terlalu rendah untuk dilewati. */
const STAIR_SOLIDS = [
  { at: 3.44, scale: 0.7 },
  { at: 6.1, scale: 1.8 },
  { at: 7.2, scale: 1.8 },
  { at: 8.2, scale: 1.8 },
] as const;
const CLEAR_EVERY_M = 4;

interface Site {
  roads: RoadIndex;
  placer: PropPlacer;
  isFree: FreeSpot;
}

/** Panjang garis yang berada di atas aspal jalan besar. */
function roadBelow(a: Point, b: Point, roads: RoadIndex): number {
  const steps = Math.ceil(distance(a, b));
  const isOver = (p: Point) =>
    roads.nearest(p, 12, ({ cls, width }) => BIG_ROADS.has(cls) && width > 0) !== null &&
    roads.clearance(p, 12) < 0;
  return Array.from({ length: steps }, (_, i) => lerpPoint(a, b, (i + 0.5) / steps)).filter(isOver).length;
}

/** Titik di trotoar tempat jembatan bertumpu, dicari dari ujungnya ke arah luar. */
function landing(from: Point, heading: number, isFree: FreeSpot): Point | null {
  for (let out = 0; out <= END.searchM; out += 0.5) {
    const p = beside({ at: from, heading }, out, 0);
    if (isFree(p, END.wallM, END.roadM)) return p;
  }
  return null;
}

/** Tangga turun sejajar jalan, ke sisi mana pun yang kosong. */
function addStairs(out: ChunkMeshes, end: Point, outward: number, { placer, isFree }: Site): void {
  const top = beside({ at: end, heading: outward }, -END.insetM, 0);
  const down = [outward + HALF_TURN, outward - HALF_TURN].find((heading) => {
    for (let at: number = STAIRS.fromM; at <= STAIRS.fromM + STAIRS.runM + 0.5; at += STAIRS.checkEveryM)
      if (!isFree(beside({ at: top, heading }, at, 0), STAIRS.wallM, STAIRS.roadM)) return false;
    return true;
  });
  if (down === undefined) return;
  const [x, y] = beside({ at: top, heading: down }, STAIRS.fromM, 0);
  const shape = { width: STAIRS.runM, height: 0, art: 0, mount: 'stairs', poleAside: 0 } as const;
  out.addSign({ x, y, z: DECK_M, yaw: down, ...shape });
  for (const { at, scale } of STAIR_SOLIDS)
    placer.stand('signPole', 0, beside({ at: [x, y], heading: down }, at, 0), down, scale);
}

/** Jembatan penyeberangan yang memang tercatat di OpenStreetMap, dipasang di letak aslinya. */
export function addFootbridges(
  out: ChunkMeshes,
  { data, roads }: { data: OsmData; roads: RoadIndex },
  placer: PropPlacer,
  isFree: FreeSpot,
): void {
  const ads = new Variety();
  for (const element of data.elements) {
    if (element.type !== 'way' || element.tags?.highway !== 'footway' || element.tags.bridge !== 'yes')
      continue;
    const line = toPoints(element.geometry);
    const [first, last] = [line[0]!, line.at(-1)!];
    if (roadBelow(first, last, roads) < MIN_ROAD_M) continue;
    const heading = Math.atan2(last[1] - first[1], last[0] - first[0]);
    const [a, b] = [landing(first, heading + Math.PI, isFree), landing(last, heading, isFree)];
    if (!a || !b) continue;
    const [width, middle] = [distance(a, b), lerpPoint(a, b, 0.5)];
    const wide = BILLBOARDS.map((_, i) => artOf('wide', i));
    const art = ads.pick(wide, middle, element.id % 1e6);
    const [x, y] = middle;
    const yaw = heading - HALF_TURN;
    out.addSign({ x, y, z: DECK_M, yaw, width, height: 0, art, mount: 'bridge', poleAside: 0 });
    for (const [end, outward] of [
      [a, heading + Math.PI],
      [b, heading],
    ] as const) {
      const foot = beside({ at: end, heading: outward }, -PILLAR.insetM, 0);
      placer.stand('signPole', 0, foot, yaw, PILLAR.scale);
      addStairs(out, end, outward, { roads, placer, isFree });
    }
    for (let at = 0; at <= width; at += CLEAR_EVERY_M) placer.keepLow(lerpPoint(a, b, at / width));
  }
}
