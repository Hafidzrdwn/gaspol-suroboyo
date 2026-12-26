import type { TreeKind } from '../../src/world/treeKinds';
import { distance, distanceToSegment, hash01, insideRings, oriented } from './geometry';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside, frameAlong } from './roadLine';
import type { FlatArea } from './water';
import { YARD_PIECE_M } from './yardWalls';

const NAME = 'Komplek Tugu Pahlawan';
/** Bentuk 4 `yardWall`: tembok batu gelap dengan perdu di baliknya. */
const WALL = { form: 4, insetM: 0.5, roadGapM: 0.5, wallGapM: 0.4 } as const;
const LAMP = { insetM: 15, everyM: 13, roadGapM: 1 } as const;
/** Celah gerbang selatan dan gerbang di Jalan Pahlawan. */
const GATES: readonly { at: Point; radiusM: number }[] = [
  { at: [-463, 1332], radiusM: 7 },
  { at: [-394, 1434], radiusM: 6 },
];
/** Tiga baris pohon rapat di tepi. Tengahnya lapangan rumput terbuka, seperti di foto. */
const TREE_ROWS = [
  { insetM: 3.6, everyM: 6.6 },
  { insetM: 8.6, everyM: 8 },
  { insetM: 13, everyM: 11 },
] as const;
const KINDS: readonly TreeKind[] = ['rainTree', 'shadeTree', 'tabebuya', 'shadeTree', 'rainTree', 'palm'];
const NEAR_M = 9;

export const isMemorial = ({ name }: FlatArea) => name === NAME;

/** Benar di dalam kompleks dan di trotoar yang menempel padanya. */
export function isAtMemorial(p: Point, parks: readonly FlatArea[]): boolean {
  const rings = parks.find(isMemorial)?.rings;
  if (!rings) return false;
  const ring = rings[0]!;
  return (
    insideRings(p, rings) ||
    ring.some((a, i) => distanceToSegment(p, a, ring[(i + 1) % ring.length]!) < NEAR_M)
  );
}

/** Tembok, pohon, dan lampu di sekeliling lapangan Tugu Pahlawan. */
export function addMemorialPark({ rings }: FlatArea, placer: PropPlacer): void {
  const ring = oriented(rings[0]!, true);
  const closed = [...ring, ring[0]!];
  const length = closed.slice(1).reduce((sum, p, i) => sum + distance(closed[i]!, p), 0);
  const walk = (everyM: number, insetM: number, visit: (p: Point, heading: number, n: number) => void) => {
    for (let n = 0; n * everyM < length; n++) {
      const frame = frameAlong(closed, n * everyM);
      const p = beside(frame, 0, insetM);
      const isGate = GATES.some(({ at, radiusM }) => distance(p, at) < radiusM);
      if (!isGate && insideRings(p, rings)) visit(p, frame.heading, n);
    }
  };
  walk(YARD_PIECE_M, WALL.insetM, (p, heading) => {
    if (placer.canStand(p, WALL.roadGapM, WALL.wallGapM, 'yardWall'))
      placer.stand('yardWall', WALL.form, p, heading);
  });
  walk(LAMP.everyM, LAMP.insetM, (p, heading) => {
    if (placer.canStand(p, LAMP.roadGapM)) placer.stand('gardenLamp', 0, p, heading);
  });
  for (const [r, { insetM, everyM }] of TREE_ROWS.entries())
    walk(everyM, insetM + (r % 2), (p, _, n) => {
      placer.plant(KINDS[Math.floor(hash01(n, 610 + r) * KINDS.length)]!, p, 1.4);
    });
}
