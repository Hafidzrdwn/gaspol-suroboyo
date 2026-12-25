import { distance, hash01, rectOf } from './geometry';
import type { Point } from './project';
import { SpatialIndex } from './spatialIndex';

const REACH_M = 220;

/** Memilih gambar yang kembarannya paling jauh, jadi papan yang sama tidak berdekatan. */
export class Variety {
  private readonly used = new SpatialIndex<{ at: Point; art: number }>();

  pick(arts: readonly number[], at: Point, seed: number): number {
    const near = [...this.used.near(rectOf([at], REACH_M))];
    const roomOf = (art: number) =>
      Math.min(REACH_M, ...near.filter((other) => other.art === art).map((other) => distance(other.at, at)));
    const first = Math.floor(hash01(seed, 77) * arts.length);
    const turned = arts.map((_, i) => arts[(first + i) % arts.length]!);
    const rooms = turned.map(roomOf);
    const art = turned[rooms.indexOf(Math.max(...rooms))]!;
    this.used.add(rectOf([at]), { at, art });
    return art;
  }
}
