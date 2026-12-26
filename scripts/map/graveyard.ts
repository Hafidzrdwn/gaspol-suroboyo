import { distance, hash01, insideRings, oriented } from './geometry';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside, frameAlong } from './roadLine';
import type { FlatArea } from './water';
import { YARD_PIECE_M } from './yardWalls';

const NAME = 'Makam Peneleh';
/** Bentuk 1 `yardWall`: tembok abu berjeruji besi, supaya nisannya terlihat dari jalan. */
const WALL = { form: 1, insetM: 0.6, roadGapM: 0.4, wallGapM: 0.3 } as const;
/** Bentuk `tomb`: 0 nisan rebah, 1 tugu, 2 bercungkup genteng, 3 nisan rendah berkeliling batu. */
const TOMB = {
  forms: [0, 0, 3, 3, 1, 0, 2, 3],
  acrossM: 5,
  aheadM: 4.2,
  filled: 0.78,
  insetM: 3,
} as const;

/** Pohon peneduh di sela nisan. */
const TREES = { chance: 0.4, kinds: ['shadeTree', 'rainTree', 'shadeTree'] } as const;

export const isGraveyard = ({ name }: FlatArea) => name === NAME;

/** Makam Belanda Peneleh: tembok keliling dan deretan nisan tua di bawah pohon. */
export function addGraveyard({ rings, rect }: FlatArea, placer: PropPlacer): void {
  const ring = oriented(rings[0]!, true);
  const closed = [...ring, ring[0]!];
  const length = closed.slice(1).reduce((sum, p, i) => sum + distance(closed[i]!, p), 0);
  for (let along = YARD_PIECE_M / 2; along < length; along += YARD_PIECE_M) {
    const frame = frameAlong(closed, along);
    const p = beside(frame, 0, WALL.insetM);
    if (placer.canStand(p, WALL.roadGapM, WALL.wallGapM, 'yardWall'))
      placer.stand('yardWall', WALL.form, p, frame.heading);
  }
  const [a, b] = [ring[0]!, ring[1]!];
  const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const middle: Point = [(rect.minX + rect.maxX) / 2, (rect.minY + rect.maxY) / 2];
  const reach = Math.hypot(rect.maxX - rect.minX, rect.maxY - rect.minY) / 2;
  const [rows, columns] = [Math.ceil(reach / TOMB.aheadM), Math.ceil(reach / TOMB.acrossM)];
  for (let i = -rows; i <= rows; i++)
    for (let j = -columns; j <= columns; j++) {
      const random = (salt: number) => hash01((i + 200) * 997 + j + 200, salt);
      const shift = (random(702) - 0.5) * 0.9;
      const p = beside({ at: middle, heading }, i * TOMB.aheadM + shift, j * TOMB.acrossM + shift);
      const corners = [0, 1, 2, 3].map((n) => beside({ at: p, heading: (n * Math.PI) / 2 }, TOMB.insetM, 0));
      if (!corners.every((corner) => insideRings(corner, rings))) continue;
      if (random(701) > TOMB.filled) {
        if (random(705) < TREES.chance) placer.plant(TREES.kinds[Math.floor(random(706) * 3)]!, p, 1.5);
        continue;
      }
      if (!placer.canStand(p, 1.5, 1, 'tomb')) continue;
      const form = TOMB.forms[Math.floor(random(703) * TOMB.forms.length)]!;
      placer.stand('tomb', form, p, heading + (random(704) - 0.5) * 0.14);
    }
}
