import type { Arc, Junction, Size } from './arc';
import { createAxis, headingOn, reversed } from './axis';
import { Clusters, type SignalPlan, type TrafficRoad } from './clusters';
import { linkExits } from './exits';
import { forwardLanes } from './laneRules';

const SIZES: readonly Size[] = [0, 1, 2];
const NARROWEST_LANE_M = 1.9;
const USUAL_LANE_M = 2.5;
const CAR_GANG_M = 3.5;
const BUS_LANE_M = 2.6;
const BUS_RANK = 2;
const SHORTEST_ARC_M = 1;

function fits({ road, rival, widthM, laneM }: Arc, size: Size): boolean {
  if (size === 0) return true;
  if (size === 1) return rival === null || widthM >= CAR_GANG_M;
  return rival === null && road.rank >= BUS_RANK && laneM >= BUS_LANE_M;
}

/** Jalan yang akhirnya buntu ditutup satu per satu, sampai sisanya bisa dilalui terus. */
function closeDeadEnds(arcs: readonly Arc[]): void {
  const sources = new Map<Arc, Arc[]>();
  for (const arc of arcs) sources.set(arc, []);
  for (const arc of arcs) for (const { to } of arc.exits) sources.get(to)!.push(arc);
  for (const size of SIZES) {
    for (const arc of arcs) arc.takes[size] = fits(arc, size);
    const toCheck = [...arcs];
    for (let arc = toCheck.pop(); arc; arc = toCheck.pop()) {
      if (!arc.takes[size] || arc.exits.some(({ to }) => to.takes[size])) continue;
      arc.takes[size] = false;
      toCheck.push(...(sources.get(arc) ?? []));
    }
  }
}

/** Semua lajur, garis henti, dan belokan yang boleh, dihitung sekali dari data jalan. */
export class Network {
  readonly arcs: Arc[] = [];

  constructor(roads: readonly TrafficRoad[], signals: readonly SignalPlan[]) {
    const clusters = new Clusters(roads, signals);
    const junctions = new Map<number, Junction>();
    const junctionAt = (node: number) => {
      const id = clusters.idOf(node);
      const junction = junctions.get(id) ?? { isShared: false, holders: [] };
      junctions.set(id, junction);
      return junction;
    };
    for (const road of roads) if (!clusters.isInner(road)) this.addRoad(road, clusters, junctionAt);
    for (const { phases, approaches } of signals)
      for (const approach of approaches) this.light(approach, phases);
    for (const arc of this.arcs) {
      arc.startYaw = headingOn(arc.axis, arc.start);
      arc.endYaw = headingOn(arc.axis, arc.end);
    }
    linkExits(this.arcs, roads, clusters);
    closeDeadEnds(this.arcs);
  }

  private addRoad(road: TrafficRoad, clusters: Clusters, junctionAt: (node: number) => Junction): void {
    const isTight = road.width / road.lanes < NARROWEST_LANE_M;
    const lanes = isTight ? Math.max(1, Math.floor(road.width / USUAL_LANE_M)) : road.lanes;
    const ahead = forwardLanes({ lanes, oneway: road.oneway });
    const isGang = !road.oneway && lanes === 1;
    const [clearFrom, clearTo] = [clusters.clearOf(road, false), clusters.clearOf(road, true)];
    const add = (count: number, isBack: boolean): Arc => {
      const axis = createAxis(isBack ? reversed(road.points) : road.points);
      const end = Math.max(axis.length - (isBack ? clearFrom : clearTo), axis.length / 2);
      const arc: Arc = {
        id: this.arcs.length,
        road,
        isBack,
        from: isBack ? road.to : road.from,
        to: isBack ? road.from : road.to,
        axis,
        start: Math.min(isBack ? clearTo : clearFrom, end - SHORTEST_ARC_M),
        end,
        startYaw: 0,
        endYaw: 0,
        lanes: count,
        laneM: road.width / lanes,
        widthM: road.width,
        rival: null,
        junction: junctionAt(isBack ? road.from : road.to),
        exits: [],
        signal: null,
        takes: { 0: true, 1: true, 2: true },
      };
      this.arcs.push(arc);
      return arc;
    };
    const there = add(ahead, false);
    if (road.oneway) return;
    const back = add(isGang ? 1 : lanes - ahead, true);
    if (isGang) [there.rival, back.rival] = [back, there];
  }

  private light({ road, atEnd, phase, stopAlongM }: SignalPlan['approaches'][number], phases: number): void {
    const arc = this.arcs.find((other) => other.road === road && other.isBack !== atEnd);
    if (!arc) return;
    arc.signal = { phase, phases };
    arc.end = atEnd ? stopAlongM : arc.axis.length - stopAlongM;
    arc.start = Math.min(arc.start, arc.end - SHORTEST_ARC_M);
  }
}
