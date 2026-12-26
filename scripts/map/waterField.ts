import { hasSidewalk, walkwayM } from '../../src/world/roadTraits';
import type { GridRect, Sample } from './contour';
import { distance, distanceToSegment, inRect, lerpPoint, rectOf } from './geometry';
import type { Point, Rect } from './project';
import type { RoadGraph } from './roads';
import { type FlatArea, isInAny } from './water';

/** Lebih jauh dari ini, jarak ke tepian tidak mengubah bentuknya. */
const REACH_M = 4;
const LAND = -REACH_M;
const PIECE_M = 2;
const SIDE_M = 0.3;
/** Ruang di antara tepi trotoar dan sungai, cukup untuk bibir tanggul dan pagarnya. */
const ROAD_MARGIN_M = 0.9;
const BUILDING_MARGIN_M = 0.6;

export interface Obstacles {
  graph: RoadGraph;
  /** Gedung dan tanggul rel. */
  solids: ReadonlyArray<Pick<FlatArea, 'rings'>>;
}

const edgesOf = (ring: readonly Point[]) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]!] as const);

/** Jarak bertanda ke tepi sungai di tiap titik bulat: positif di air, negatif di darat. */
export class WaterField {
  readonly rect: GridRect;
  private readonly zone: Rect;
  private readonly columns: number;
  private readonly values: Float32Array;

  constructor(water: readonly FlatArea[], zone: Rect, { graph, solids }: Obstacles) {
    this.zone = zone;
    const wide = rectOf(
      water.flatMap(({ rings }) => rings.flat()),
      REACH_M + 1,
    );
    this.rect = {
      minX: Math.floor(wide.minX),
      minY: Math.floor(wide.minY),
      maxX: Math.ceil(wide.maxX),
      maxY: Math.ceil(wide.maxY),
    };
    this.columns = this.rect.maxX - this.rect.minX + 1;
    this.values = new Float32Array(this.columns * (this.rect.maxY - this.rect.minY + 1)).fill(LAND);
    for (const { rings } of water) this.fill(rings, () => REACH_M);
    this.measureShore(water, zone);
    this.keepRoads(graph);
    for (const { rings } of solids) this.keepBuilding(rings);
  }

  /** Di luar kisi selalu daratan. Di luar petak, sungainya dianggap terus lurus. */
  readonly at: Sample = (x, y) => {
    const { minX, minY, maxX, maxY } = this.zone;
    const i = this.indexOf(
      Math.min(Math.max(x, Math.ceil(minX)), Math.floor(maxX)),
      Math.min(Math.max(y, Math.ceil(minY)), Math.floor(maxY)),
    );
    return i < 0 ? LAND : this.values[i]!;
  };

  /** Ada titik yang berada di dalam keduanya. */
  touches(other: WaterField): boolean {
    const { minX, minY } = this.rect;
    return this.values.some(
      (value, i) => value > 0 && other.at(minX + (i % this.columns), minY + Math.floor(i / this.columns)) > 0,
    );
  }

  private indexOf(x: number, y: number): number {
    const { minX, minY, maxX, maxY } = this.rect;
    return x < minX || y < minY || x > maxX || y > maxY ? -1 : (y - minY) * this.columns + x - minX;
  }

  /** Mengunjungi titik di dalam cincin, baris demi baris. */
  private fill(rings: readonly Point[][], change: (before: number) => number): void {
    const { minY, maxY } = rectOf(rings.flat());
    for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
      const cuts = rings
        .flatMap(edgesOf)
        .filter(([a, b]) => a[1] > y !== b[1] > y)
        .map(([a, b]) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]))
        .sort((a, b) => a - b);
      for (let n = 0; n + 1 < cuts.length; n += 2)
        for (let x = Math.ceil(cuts[n]!); x <= cuts[n + 1]!; x++) {
          const i = this.indexOf(x, y);
          if (i >= 0) this.values[i] = change(this.values[i]!);
        }
    }
  }

  private around(a: Point, b: Point, reach: number, visit: (i: number, away: number) => void): void {
    const { minX, minY, maxX, maxY } = rectOf([a, b], reach);
    for (let y = Math.ceil(minY); y <= maxY; y++)
      for (let x = Math.ceil(minX); x <= maxX; x++) {
        const i = this.indexOf(x, y);
        if (i >= 0) visit(i, distanceToSegment([x, y], a, b));
      }
  }

  /** Sambungan dua poligon sungai dan garis batas petak bukan tepian. */
  private measureShore(water: readonly FlatArea[], zone: Rect): void {
    for (const [a, b] of water.flatMap(({ rings }) => rings.flatMap(edgesOf))) {
      const length = distance(a, b);
      if (length < 1e-6) continue;
      const pieces = Math.ceil(length / PIECE_M);
      const side: Point = [((b[1] - a[1]) / length) * SIDE_M, ((a[0] - b[0]) / length) * SIDE_M];
      for (let n = 0; n < pieces; n++) {
        const [x, y] = lerpPoint(a, b, (n + 0.5) / pieces);
        const sides: Point[] = [
          [x + side[0], y + side[1]],
          [x - side[0], y - side[1]],
        ];
        if (sides.some((p) => !inRect(p, zone)) || sides.every((p) => isInAny(p, water))) continue;
        this.around(lerpPoint(a, b, n / pieces), lerpPoint(a, b, (n + 1) / pieces), REACH_M, (i, away) => {
          const before = this.values[i]!;
          this.values[i] = before > 0 ? Math.min(before, away) : Math.max(before, -away);
        });
      }
    }
  }

  /** Jalan yang bukan jembatan selalu di darat. */
  private keepRoads({ edges }: RoadGraph): void {
    for (const { bridge, width, cls, name, points } of edges) {
      if (bridge) continue;
      const half = width / 2 + (hasSidewalk(cls) ? walkwayM(name) : 0) + ROAD_MARGIN_M;
      points.slice(1).forEach((b, n) => {
        this.around(points[n]!, b, half + REACH_M, (i, away) => {
          this.values[i] = Math.min(this.values[i]!, away - half);
        });
      });
    }
  }

  private keepBuilding(rings: readonly Point[][]): void {
    for (const [a, b] of edgesOf(rings[0]!))
      this.around(a, b, BUILDING_MARGIN_M + REACH_M, (i, away) => {
        this.values[i] = Math.min(this.values[i]!, away - BUILDING_MARGIN_M);
      });
    this.fill(rings, (before) => Math.min(before, -BUILDING_MARGIN_M));
  }
}
