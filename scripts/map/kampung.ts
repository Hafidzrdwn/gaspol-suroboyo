import type { RoadClass } from '../../src/world/mapFormat';
import { artOf, GATES } from '../../src/world/signArt';
import type { ChunkMeshes } from './chunkMeshes';
import { districtOf } from './districts';
import { type FreeSpot, Spacing } from './freeSpot';
import { distance, hash01, lerpPoint, rectOf } from './geometry';
import { edgeLength, type Junction, junctionsOf } from './junctions';
import { kerbSpot } from './kerbside';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside, frameAlong } from './roadLine';
import type { RoadEdge, RoadGraph } from './roads';
import { SpatialIndex } from './spatialIndex';
import { Variety } from './variety';

const GANG: ReadonlySet<RoadClass> = new Set(['residential', 'living_street']);
const WIRED: ReadonlySet<RoadClass> = new Set(['residential', 'living_street', 'unclassified', 'tertiary']);
const POLE = {
  everyM: 5,
  apartM: 24,
  gapM: 0.32,
  reachM: 38,
  wireZ: 7.95,
  sagM: 0.55,
  trafoShare: 0.09,
} as const;
const MAX_WIRES = 2;
const GATE = { chance: 0.6, behindM: 3.2, gapM: 0.5, maxRoadM: 7, apartM: 45, minRoadM: 24, z: 4.6 } as const;
/** Rentetan bendera segitiga merah putih di sebagian gang. */
const BUNTING = { chance: 0.3, everyM: 3.2, most: 7, reachM: 0.7, z: 3.9, sagM: 0.35, minRoadM: 30 } as const;
const LIGHTS = { street: 'Jalan Tunjungan', everyM: 15, gapM: 0.75, z: 7.2, sagM: 0.5, motifs: 4 } as const;
/** Skala tiang tipis terhadap tiang palang iklan. */
const THIN_POLE = 0.2;

/** Tiang listrik dan kabelnya, gapura gang, dan lampu hias yang melintang di atas jalan. */
export class KampungPlacer {
  private readonly out: ChunkMeshes;
  private readonly placer: PropPlacer;
  private readonly isFree: FreeSpot;
  private readonly junctions: Map<number, Junction>;
  private readonly poles = new SpatialIndex<Point>();
  private readonly polesApart = new Spacing();
  private readonly gatesApart = new Spacing();
  private readonly gates = new Variety();
  private strings = 0;

  constructor(out: ChunkMeshes, placer: PropPlacer, isFree: FreeSpot, graph: RoadGraph) {
    this.out = out;
    this.placer = placer;
    this.isFree = isFree;
    this.junctions = junctionsOf(graph);
  }

  line(edge: RoadEdge): void {
    if (GANG.has(edge.cls)) this.addGates(edge);
    if (edge.cls === 'living_street') this.addBunting(edge);
    if (WIRED.has(edge.cls) || districtOf(edge) === 'oldTown') this.addPoles(edge);
    if (edge.name === LIGHTS.street) this.addLights(edge);
  }

  private addPoles(edge: RoadEdge): void {
    const side = hash01(edge.wayId, 71) < 0.5 ? 1 : -1;
    for (let along = 2.5; along < edgeLength(edge) - 2; along += POLE.everyM) {
      const { p, heading } = kerbSpot(edge, along, side, POLE.gapM);
      if (!this.polesApart.isApart(p, POLE.apartM)) continue;
      if (!this.placer.canStand(p, POLE.gapM - 0.12, 0.15)) continue;
      const form = hash01(edge.wayId + Math.round(along), 72) < POLE.trafoShare ? 1 : 0;
      this.placer.stand('utilityPole', form, p, heading);
      this.connect(p);
      this.polesApart.add(p);
      this.poles.add(rectOf([p]), p);
    }
  }

  /** Kabel ke tiang terdekat yang sudah berdiri, asal tidak menembus gedung. */
  private connect(p: Point): void {
    const near = [...this.poles.near(rectOf([p], POLE.reachM))]
      .filter((other) => distance(other, p) < POLE.reachM)
      .filter((other) =>
        [0.2, 0.4, 0.6, 0.8].every((share) => this.isFree(lerpPoint(p, other, share), 0, -99)),
      )
      .sort((a, b) => distance(a, p) - distance(b, p));
    for (const other of near.slice(0, MAX_WIRES)) this.span(p, other, 'cable', POLE.wireZ, POLE.sagM);
  }

  private span(
    a: Point,
    b: Point,
    mount: 'cable' | 'lights' | 'bunting',
    z: number,
    sag: number,
    art = 0,
  ): void {
    const [x, y] = lerpPoint(a, b, 0.5);
    const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
    this.out.addSign({ x, y, z, yaw, width: distance(a, b), height: sag, art, mount, poleAside: 0 });
  }

  /** Gapura hanya di mulut gang yang bertemu jalan lebih besar. */
  private addGates(edge: RoadEdge): void {
    if (edge.width > GATE.maxRoadM || edgeLength(edge) < GATE.minRoadM) return;
    for (const atEnd of [false, true]) {
      const { edges } = this.junctions.get(atEnd ? edge.to : edge.from)!;
      const bigger = edges.filter(({ cls }) => !GANG.has(cls) && cls !== 'service');
      if (bigger.length === 0 || hash01(edge.wayId + Number(atEnd), 81) > GATE.chance) continue;
      const back = Math.max(...bigger.map(({ width }) => width)) / 2 + GATE.behindM;
      const frame = frameAlong(edge.points, atEnd ? edgeLength(edge) - back : back);
      const reach = edge.width / 2 + GATE.gapM;
      const ends = [-reach, reach].map((left) => beside(frame, 0, left));
      if (!this.gatesApart.isApart(frame.at, GATE.apartM)) continue;
      if (!ends.every((end) => this.placer.canStand(end, GATE.gapM - 0.15, 0.1))) continue;
      for (const end of ends) this.placer.stand('signPole', 0, end, frame.heading);
      this.gatesApart.add(frame.at);
      const arts = GATES.map((_, i) => artOf('gate', i));
      const art = this.gates.pick(arts, frame.at, edge.wayId);
      const [x, y] = frame.at;
      const yaw = frame.heading + (atEnd ? 0 : Math.PI);
      this.out.addSign({
        x,
        y,
        z: GATE.z,
        yaw,
        width: 2 * reach,
        height: 1,
        art,
        mount: 'gate',
        poleAside: 0,
      });
    }
  }

  private addBunting(edge: RoadEdge): void {
    const length = edgeLength(edge);
    if (length < BUNTING.minRoadM || hash01(edge.wayId, 91) > BUNTING.chance) return;
    const first = 6 + hash01(edge.wayId, 92) * (length - BUNTING.minRoadM + 6);
    for (let n = 0; n < BUNTING.most; n++) {
      const along = first + n * BUNTING.everyM;
      if (along > length - 4) return;
      const frame = frameAlong(edge.points, along);
      const reach = edge.width / 2 + BUNTING.reachM;
      this.span(beside(frame, 0, -reach), beside(frame, 0, reach), 'bunting', BUNTING.z, BUNTING.sagM);
    }
  }

  private addLights(edge: RoadEdge): void {
    const reach = edge.width / 2 + LIGHTS.gapM;
    for (let along = 6; along < edgeLength(edge) - 4; along += LIGHTS.everyM) {
      const frame = frameAlong(edge.points, along);
      const [right, left] = [beside(frame, 0, -reach), beside(frame, 0, reach)];
      if (![right, left].every((end) => this.placer.canStand(end, LIGHTS.gapM - 0.15, 0.2))) continue;
      for (const end of [right, left]) this.placer.stand('signPole', 0, end, frame.heading, THIN_POLE);
      this.span(right, left, 'lights', LIGHTS.z, LIGHTS.sagM, this.strings++ % LIGHTS.motifs);
    }
  }
}
