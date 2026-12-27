import { turnTo } from '../../src/sim/traffic/laneRules';
import { POST_SIGNS, type PostSign } from '../../src/world/mapFormat';
import { aspectOf, boardArt } from '../../src/world/signArt';
import type { ChunkMeshes } from './chunkMeshes';
import { headingBefore } from './crossings';
import { Spacing } from './freeSpot';
import { hash01 } from './geometry';
import { edgeLength } from './junctions';
import { BIG_ROADS, type KerbSpot, kerbSpot, leftSides } from './kerbside';
import type { PropPlacer } from './propPlacer';
import { beside } from './roadLine';
import type { RoadEdge } from './roads';
import type { PlacedApproach, PlacedSignal } from './signals';
import type { StreetNames } from './streetNames';

const POST_GAP_M = 0.5;
/** Jarak dua rambu yang sama. Satu jalan di OSM sering terpotong jadi banyak ruas pendek. */
const SAME_SIGN_M: Record<PostSign, number> = {
  noParking: 55,
  noStopping: 70,
  oneWay: 160,
  noEntry: 160,
  limit40: 250,
  crossing: 12,
};
const PARKING_EVERY_M = 95;
const MIN_ROAD_M = 34;
const ZEBRA_SIGN_BACK_M = 7;
const GUIDE = {
  backM: [38, 30, 48, 24],
  width: 3.7,
  row: 0.62,
  margin: 0.17,
  low: 5.3,
  poleGap: 0.7,
} as const;
const PLATE = { width: 1.5, gap: 0.09, z: 2.45 } as const;
/** Tiang papan penunjuk terhadap tiang palang iklan. */
const GUIDE_POLE = 0.4;

export class TrafficSignPlacer {
  private readonly out: ChunkMeshes;
  private readonly placer: PropPlacer;
  private readonly names: StreetNames;
  private readonly posted = new Map(POST_SIGNS.map((sign) => [sign, new Spacing()]));

  constructor(out: ChunkMeshes, placer: PropPlacer, names: StreetNames) {
    this.out = out;
    this.placer = placer;
    this.names = names;
  }

  /** Rambu di sepanjang jalan, semuanya di kiri pengendara. */
  line(edge: RoadEdge): void {
    const length = edgeLength(edge);
    if (length < MIN_ROAD_M) return;
    if (edge.oneway) {
      this.post('oneWay', kerbSpot(edge, 11, 1, POST_GAP_M));
      const { p, heading } = kerbSpot(edge, length - 11, -1, POST_GAP_M);
      this.post('noEntry', { p, heading });
    } else if (BIG_ROADS.has(edge.cls)) this.post('limit40', kerbSpot(edge, 14, 1, POST_GAP_M));
    for (const side of leftSides(edge))
      for (let along = 26; along < length - 12; along += PARKING_EVERY_M) {
        const sign = hash01(edge.wayId + Math.round(along), 71) < 0.6 ? 'noParking' : 'noStopping';
        this.post(sign, kerbSpot(edge, along, side, POST_GAP_M));
      }
  }

  crossing({ approaches, exits }: PlacedSignal): void {
    for (const approach of approaches) {
      if (approach.hasZebra) this.post('crossing', this.before(approach, ZEBRA_SIGN_BACK_M, POST_GAP_M));
      if (BIG_ROADS.has(approach.edge.cls)) this.guide(approach, exits);
    }
  }

  /** Papan nama jalan kecil yang menempel di tiang lampu merah. */
  namePlates({ approaches }: PlacedSignal): void {
    for (const { pole, edge } of approaches) {
      const art = pole && edge.name !== '' ? this.names.artFor(edge.name) : undefined;
      if (!pole || art === undefined) continue;
      const [x, y] = beside({ at: [pole.x, pole.y], heading: pole.yaw }, 0, PLATE.width / 2 + PLATE.gap);
      const height = PLATE.width / aspectOf('street');
      this.out.addSign({
        x,
        y,
        z: PLATE.z,
        yaw: pole.yaw,
        width: PLATE.width,
        height,
        art,
        mount: 'plate',
        poleAside: 0,
      });
    }
  }

  private post(sign: PostSign, { p, heading }: KerbSpot): void {
    const alike = this.posted.get(sign)!;
    if (!alike.isApart(p, SAME_SIGN_M[sign]) || !this.placer.canStand(p, POST_GAP_M - 0.15)) return;
    this.placer.stand('roadSign', POST_SIGNS.indexOf(sign), p, heading + Math.PI);
    alike.add(p);
  }

  private before({ edge, atEnd, stopAlongM }: PlacedApproach, back: number, gap: number): KerbSpot {
    return kerbSpot(edge, stopAlongM + (atEnd ? -back : back), atEnd ? 1 : -1, gap);
  }

  /** Papan hijau di lengan tiang, berisi nama jalan asli yang dicapai dari simpang di depannya. */
  private guide(approach: PlacedApproach, exits: PlacedSignal['exits']): void {
    const heading = headingBefore(approach, 0);
    const rows = (['straight', 'left', 'right'] as const).flatMap((turn) => {
      const exit = exits.find(({ name, heading: way }) => name !== '' && turnTo(heading, way) === turn);
      const street = exit && this.names.artFor(exit.name);
      return street === undefined ? [] : [{ turn, street }];
    });
    if (rows.length === 0) return;
    const length = edgeLength(approach.edge);
    const spots = GUIDE.backM
      .filter((back) => back + 25 < length)
      .map((back) => this.before(approach, back, GUIDE.poleGap));
    const spot = spots.find(({ p }) => this.placer.canStand(p, GUIDE.poleGap - 0.2));
    if (!spot) return;
    this.placer.stand('signPole', 0, spot.p, spot.heading, GUIDE_POLE);
    this.placer.keepInSight(spot.p);
    this.drawGuide(spot, rows);
  }

  private drawGuide(
    { p, heading }: KerbSpot,
    rows: ReadonlyArray<{ turn: 'straight' | 'left' | 'right'; street: number }>,
  ) {
    const height = rows.length * GUIDE.row + 2 * GUIDE.margin;
    const poleAside = GUIDE.width / 2 + GUIDE.poleGap + 0.4;
    const top = GUIDE.low + height;
    const put = (left: number, z: number, width: number, tall: number, art: number, isBoard = false) => {
      const [x, y] = beside({ at: p, heading }, 0, left - poleAside);
      const mount = isBoard ? 'guide' : 'flat';
      this.out.addSign({ x, y, z, yaw: heading + Math.PI, width, height: tall, art, mount, poleAside });
    };
    put(0, GUIDE.low + height / 2, GUIDE.width, height, boardArt('guideBoard'), true);
    const text = Math.min(GUIDE.width - 0.95, GUIDE.row * aspectOf('street'));
    rows.forEach(({ turn, street }, n) => {
      const z = top - GUIDE.margin - (n + 0.5) * GUIDE.row;
      put(GUIDE.width / 2 - 0.4, z, 0.5, 0.5, boardArt(turn));
      put(-0.32, z, text, text / aspectOf('street'), street);
    });
  }
}
