import { artOf, aspectOf, MENUS } from '../../src/world/signArt';
import type { ChunkMeshes } from './chunkMeshes';
import { districtOf } from './districts';
import { CORNER_BOLLARDS, type Row, rowsOf } from './furnitureRows';
import { distance, hash01, insideRings, lerpPoint, signedArea } from './geometry';
import { edgeLength, type RoadIndex } from './junctions';
import { BIG_ROADS, type KerbSpot, kerbSpot } from './kerbside';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside } from './roadLine';
import type { RoadEdge } from './roads';
import { Variety } from './variety';
import type { FlatArea } from './water';

const HALF_TURN = Math.PI / 2;
const CLOTH = { width: 1.45, out: 1.02, z: 1.18 } as const;
const CORNER_M = 4;
/** Di sisi jalan searah, jalan lain sedekat ini berarti sisi itu median. */
const MEDIAN = { probeM: 6, clearM: 5 } as const;
const PARK = { minM2: 400, insideM: 1.8, everyM: 9, roadGapM: 0.6 } as const;

/** Bangku, pot, gerobak, motor parkir, dan perabot lain di tepi jalan dan taman. */
export class FurniturePlacer {
  private readonly out: ChunkMeshes;
  private readonly placer: PropPlacer;
  private readonly roads: RoadIndex;
  private readonly menus = new Variety();

  constructor(out: ChunkMeshes, placer: PropPlacer, roads: RoadIndex) {
    this.out = out;
    this.placer = placer;
    this.roads = roads;
  }

  line(edge: RoadEdge): void {
    const length = edgeLength(edge);
    for (const side of [1, -1] as const) {
      if (BIG_ROADS.has(edge.cls) && !districtOf(edge) && length > 4 * CORNER_M)
        this.group(edge, side, CORNER_M, CORNER_BOLLARDS, 7);
      for (const [n, row] of rowsOf(edge).entries()) {
        const first = hash01(edge.wayId + edge.from, 200 + n) * row.everyM;
        for (let along = first; along < length - 2; along += row.everyM)
          this.group(edge, side, along, row, 210 + n);
      }
    }
  }

  private group(edge: RoadEdge, side: 1 | -1, along: number, row: Row, salt: number): void {
    const seed = edge.wayId + Math.round(along * 10) + side * 5003;
    if (hash01(seed, salt) > row.chance) return;
    const [least, most] = row.count ?? [1, 1];
    const count = least + Math.floor(hash01(seed, salt + 40) * (most - least + 1));
    for (let i = 0; i < count; i++) {
      const at = along + i * (row.stepM ?? 0);
      if (at > edgeLength(edge) - 1.5) return;
      const spot = kerbSpot(edge, at, side, row.gapM);
      if (edge.oneway && this.isMedian(edge, at, side)) return;
      const form = row.forms[Math.floor(hash01(seed + i, salt + 50) * row.forms.length)]!;
      this.place(spot, row, form);
    }
  }

  private isMedian(edge: RoadEdge, along: number, side: 1 | -1): boolean {
    return (
      this.roads.clearance(kerbSpot(edge, along, side, MEDIAN.probeM).p, MEDIAN.probeM + 2) < MEDIAN.clearM
    );
  }

  private place(
    { p, heading }: KerbSpot,
    { kind, gapM, wallM, nearWallM, turn = 0 }: Row,
    form: number,
  ): void {
    if (!this.placer.canStand(p, gapM - 0.12, wallM, kind)) return;
    if (nearWallM && this.placer.canStand(p, gapM - 0.12, nearWallM, kind)) return;
    const toRoad = heading - HALF_TURN;
    this.placer.stand(kind, form, p, toRoad + turn);
    if (kind === 'tent') this.hangCloths(p, toRoad);
  }

  /** Dua kain menu berjajar di muka tenda. */
  private hangCloths(at: Point, yaw: number): void {
    const arts = MENUS.map((_, i) => artOf('menu', i));
    for (const left of [-CLOTH.width / 2, CLOTH.width / 2]) {
      const [x, y] = beside({ at, heading: yaw }, CLOTH.out, left);
      const art = this.menus.pick(arts, [x, y], Math.round(x * 7 + y * 3));
      const height = CLOTH.width / aspectOf('menu');
      this.out.addSign({
        x,
        y,
        z: CLOTH.z,
        yaw,
        width: CLOTH.width,
        height,
        art,
        mount: 'flat',
        poleAside: 0,
      });
    }
  }

  /** Lampu taman, bangku beton, dan pot di sepanjang tepi dalam taman. */
  park({ rings }: FlatArea): void {
    const ring = rings[0]!;
    if (Math.abs(signedArea(ring)) < PARK.minM2) return;
    const inward = signedArea(ring) > 0 ? 1 : -1;
    let n = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const length = distance(a, b);
      const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let along = PARK.everyM / 2; along < length; along += PARK.everyM, n++) {
        const p = beside({ at: lerpPoint(a, b, along / length), heading }, 0, inward * PARK.insideM);
        const kind = (['gardenLamp', 'bench', 'planter', 'bench'] as const)[n % 4]!;
        if (!insideRings(p, rings) || !this.placer.canStand(p, PARK.roadGapM, 0.6, kind)) continue;
        this.placer.stand(kind, kind === 'gardenLamp' ? 0 : 1, p, heading + inward * HALF_TURN);
      }
    });
  }
}
