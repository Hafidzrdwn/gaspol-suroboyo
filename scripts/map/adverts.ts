import { type ArtGroup, artOf, aspectOf, BANNERS, BILLBOARDS } from '../../src/world/signArt';
import { hidesBamboo } from './bambooPark';
import type { ChunkMeshes } from './chunkMeshes';
import { type District, districtOf } from './districts';
import { hash01 } from './geometry';
import { edgeLength } from './junctions';
import { BIG_ROADS, kerbSpot, leftSides } from './kerbside';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside, frameAlong } from './roadLine';
import type { RoadEdge } from './roads';
import { Variety } from './variety';

const BILLBOARD = { everyM: 150, width: 4, height: 6, low: 5.2, roadGap: 1.1, wallGap: 2.4 } as const;
const FLAG = { everyM: 5.5, runM: 90, chance: 0.4, roadGap: 0.45 } as const;
/** Umbul-umbul merah putih paling sering terlihat, sisanya berwarna lain. */
const RED_FLAG_SHARE = 0.75;
/** Kain merah putih panjang bermotif gelombang di Pemuda, Yos Sudarso, dan Mustajab. */
const LONG_FLAG = { form: 2, everyM: 19 } as const;
const CLEAR_OF_BAMBOO_M = 75;
/** Teduh atau dipenuhi lapak, jadi tanpa umbul-umbul. */
const HAS_NO_FLAGS: ReadonlySet<District | undefined> = new Set(['civic', 'garden', 'south', 'flower']);
const HAS_LONG_FLAGS: ReadonlySet<District | undefined> = new Set(['civic', 'garden']);
const STREET_BANNER = {
  chance: 0.3,
  fromEndM: 9,
  low: 4.1,
  minRoadM: 26,
  maxWidthM: 6.5,
  roadGap: 0.35,
} as const;
const LOW_BANNER = { everyM: 120, chance: 0.45, width: 3.3, z: 1.75, roadGap: 1.45 } as const;
/** Skala tiang terhadap tiang palang iklan. */
const THIN_POLE = 0.2;

const artsOf = (group: ArtGroup, list: readonly unknown[]) => list.map((_, i) => artOf(group, i));

/** Palang iklan, spanduk, dan umbul-umbul di tepi satu jalan. */
export class AdvertPlacer {
  private readonly out: ChunkMeshes;
  private readonly placer: PropPlacer;
  private readonly banners = new Variety();
  private readonly billboards = new Variety();

  constructor(out: ChunkMeshes, placer: PropPlacer) {
    this.out = out;
    this.placer = placer;
  }

  line(edge: RoadEdge): void {
    const district = districtOf(edge);
    if (district === 'heritage') return;
    if (HAS_LONG_FLAGS.has(district)) this.addLongFlags(edge);
    if (district === 'garden' || district === 'memorial') return;
    if (BIG_ROADS.has(edge.cls) && district !== 'flower') {
      this.addBillboards(edge);
      if (!HAS_NO_FLAGS.has(district)) this.addFlags(edge);
    }
    if (edge.width <= STREET_BANNER.maxWidthM && edge.cls !== 'service') this.hangAcross(edge);
    else this.addLowBanners(edge);
  }

  private addBillboards(edge: RoadEdge): void {
    const length = edgeLength(edge);
    const first = 20 + 60 * hash01(edge.wayId, 31);
    for (const side of leftSides(edge))
      for (let along = first; along < length - 12; along += BILLBOARD.everyM) {
        const { p, heading } = kerbSpot(edge, along, side, BILLBOARD.roadGap);
        if (hidesBamboo(p, CLEAR_OF_BAMBOO_M)) continue;
        if (!this.placer.canStand(p, BILLBOARD.roadGap - 0.2, BILLBOARD.wallGap)) continue;
        const { width, height, low } = BILLBOARD;
        const art = this.billboards.pick(artsOf('billboard', BILLBOARDS), p, edge.wayId + along);
        this.placer.stand('signPole', 0, p, heading);
        this.placer.keepInSight(p);
        this.out.addSign({
          x: p[0],
          y: p[1],
          z: low + height / 2,
          yaw: heading + Math.PI,
          width,
          height,
          art,
          mount: 'billboard',
          poleAside: 0,
        });
      }
  }

  /** Umbul-umbul berjajar dalam satu rentang, lalu kosong, seperti menjelang hari besar. */
  private addFlags(edge: RoadEdge): void {
    const length = edgeLength(edge);
    const form = hash01(edge.wayId, 41) < RED_FLAG_SHARE ? 0 : 1;
    for (const side of leftSides(edge))
      for (let along = 8; along < length - 8; along += FLAG.everyM) {
        if (hash01(edge.wayId + Math.floor(along / FLAG.runM), 42) > FLAG.chance) continue;
        const { p, heading } = kerbSpot(edge, along, side, FLAG.roadGap);
        if (this.placer.canStand(p, FLAG.roadGap - 0.15)) this.placer.stand('flag', form, p, heading);
      }
  }

  private addLongFlags(edge: RoadEdge): void {
    for (const side of [1, -1] as const)
      for (let along = 6; along < edgeLength(edge) - 6; along += LONG_FLAG.everyM) {
        const { p, heading } = kerbSpot(edge, along, side, FLAG.roadGap);
        if (this.placer.canStand(p, FLAG.roadGap - 0.15))
          this.placer.stand('flag', LONG_FLAG.form, p, heading);
      }
  }

  /** Spanduk melintang di mulut gang. */
  private hangAcross(edge: RoadEdge): void {
    if (
      edgeLength(edge) < STREET_BANNER.minRoadM ||
      hash01(edge.wayId + edge.from, 51) > STREET_BANNER.chance
    )
      return;
    const frame = frameAlong(edge.points, STREET_BANNER.fromEndM);
    const reach = edge.width / 2 + STREET_BANNER.roadGap;
    this.hangBetween(
      frame.at,
      frame.heading + Math.PI,
      2 * reach,
      STREET_BANNER.low,
      STREET_BANNER.roadGap - 0.15,
    );
  }

  private addLowBanners(edge: RoadEdge): void {
    const length = edgeLength(edge);
    for (const side of leftSides(edge))
      for (let along = 45; along < length - 10; along += LOW_BANNER.everyM) {
        if (hash01(edge.wayId + Math.round(along), 61 + side) > LOW_BANNER.chance) continue;
        const { p, heading } = kerbSpot(edge, along, side, LOW_BANNER.roadGap);
        const low = LOW_BANNER.z - LOW_BANNER.width / aspectOf('banner') / 2;
        // Menghadap ke jalan, yang ada di kanan pengendara di tepi kiri.
        this.hangBetween(p, heading - Math.PI / 2, LOW_BANNER.width, low, LOW_BANNER.roadGap - 0.3);
      }
  }

  private hangBetween(at: Point, yaw: number, width: number, low: number, roadGap: number): void {
    const ends = [-width / 2, width / 2].map((left) => beside({ at, heading: yaw }, 0, left));
    if (!ends.every((end) => this.placer.canStand(end, roadGap, 0.15))) return;
    for (const end of ends) this.placer.stand('signPole', 0, end, yaw, THIN_POLE);
    const art = this.banners.pick(artsOf('banner', BANNERS), at, Math.round(at[0] * 10));
    const height = width / aspectOf('banner');
    const [x, y] = at;
    this.out.addSign({ x, y, z: low + height / 2, yaw, width, height, art, mount: 'banner', poleAside: 0 });
  }
}
