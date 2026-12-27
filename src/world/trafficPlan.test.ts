import { readFileSync } from 'node:fs';
import { beforeAll, expect, test } from 'vitest';
import { signalColor } from '../sim/signals';
import { headingOn } from '../sim/traffic/axis';
import type { Body, Bot } from '../sim/traffic/bot';
import { Network } from '../sim/traffic/network';
import { TRAFFIC_STEP_S, Traffic } from '../sim/traffic/traffic';
import { openGspl } from './decodeChunk';
import type { GraphHeader } from './mapFormat';
import { crossingsOf, roadsOf, type SignalCrossing } from './mapLoader';
import type { Road } from './roadIndex';
import { trafficPlan } from './trafficPlan';

const BOTS = 32;
const LONGEST_TOUCH_S = 1;
let network: Network;

beforeAll(async () => {
  const roads: Road[] = [];
  const crossings: SignalCrossing[] = [];
  for (const id of JSON.parse(readFileSync('public/map/areas.json', 'utf8')) as string[]) {
    const graph = await openGspl<GraphHeader>(readFileSync(`public/map/${id}/graph.gspl`));
    const own = roadsOf(graph);
    roads.push(...own);
    crossings.push(...crossingsOf(graph, own));
  }
  const plan = trafficPlan(roads, crossings);
  network = new Network(plan.roads, plan.signals);
});

/** Setengah panjang bayangan satu badan di sumbu yang menghadap `yaw`. */
const reach = (body: Body, yaw: number) =>
  Math.abs(Math.cos(body.yaw - yaw)) * body.halfLengthM +
  Math.abs(Math.sin(body.yaw - yaw)) * body.halfWidthM;

const isTouching = (a: Body, b: Body) =>
  [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2].every(
    (yaw) =>
      Math.abs((a.x - b.x) * Math.cos(yaw) + (a.y - b.y) * Math.sin(yaw)) < reach(a, yaw) + reach(b, yaw),
  );

/** Menghitung lama dua badan saling menimpa tanpa putus. */
class Touches {
  longestS = 0;
  private readonly lasting = new Map<Body, Map<Body, number>>();

  watch(bodies: readonly Body[]): void {
    for (const [i, a] of bodies.entries())
      for (const b of bodies.slice(i + 1)) {
        const own = this.lasting.get(a) ?? new Map<Body, number>();
        const seconds = isTouching(a, b) ? (own.get(b) ?? 0) + TRAFFIC_STEP_S : 0;
        this.lasting.set(a, own.set(b, seconds));
        this.longestS = Math.max(this.longestS, seconds);
      }
  }
}

const isAgainstTraffic = ({ stages, driven, yaw }: Bot) => {
  const { arc, begin, turnAt } = stages[0]!;
  return driven < turnAt && Math.cos(headingOn(arc.axis, arc.start + driven - begin) - yaw) < 0.5;
};

/** Hidung bot melewati garis henti di langkah ini. */
const crossedLine = ({ stages, halfLengthM, driven, tail }: Bot, movedM: number) =>
  [tail, stages[0]!].find((stage) => {
    const pastM = stage ? driven + halfLengthM - stage.turnAt : -1;
    return pastM > 0 && pastM <= movedM;
  });

test.each([
  ['simpang berlampu', -360, 1300],
  ['jalan besar tanpa lampu', -208, -263],
])('32 bot dua menit di %s berjalan tertib', (_name, x, y) => {
  const traffic = new Traffic(network, 1);
  traffic.wanted = BOTS;
  const touches = new Touches();
  let [crossedM, broken, against, onRed] = [0, 0, 0, 0];
  for (let seconds = 0; seconds < 120; seconds += TRAFFIC_STEP_S) {
    traffic.step(seconds, { x, y, yaw: 0, sees: () => false }, []);
    touches.watch(traffic.bots);
    for (const bot of traffic.bots) {
      const movedM = bot.speed * TRAFFIC_STEP_S;
      crossedM += movedM;
      if (!Number.isFinite(bot.x + bot.y + bot.yaw + bot.speed)) broken++;
      if (isAgainstTraffic(bot)) against++;
      const signal = crossedLine(bot, movedM)?.arc.signal;
      if (signal && signalColor(signal.phase, signal.phases, seconds) === 'red') onRed++;
    }
  }
  traffic.restart();
  expect({ broken, against, onRed }).toEqual({ broken: 0, against: 0, onRed: 0 });
  expect(touches.longestS).toBeLessThanOrEqual(LONGEST_TOUCH_S + TRAFFIC_STEP_S);
  // Rata-rata di atas 10 km/jam berarti jalannya tidak macet total.
  expect(crossedM / 120 / BOTS).toBeGreaterThan(10 / 3.6);
});

test('bot berhenti di belakang pemain yang parkir di lajurnya', () => {
  const arc = network.arcs.find(
    ({ lanes, road, end, start }) => lanes === 1 && road.rank === 2 && end - start > 80,
  )!;
  const middle = arc.axis.x.length >> 1;
  const [x, y] = [arc.axis.x[middle]!, arc.axis.y[middle]!];
  const player: Body = {
    x,
    y,
    yaw: headingOn(arc.axis, arc.axis.at[middle]!),
    speed: 0,
    halfLengthM: 2.1,
    halfWidthM: 0.85,
  };
  const traffic = new Traffic(network, 1);
  traffic.wanted = BOTS;
  let [nearestM, hits] = [Number.POSITIVE_INFINITY, 0];
  for (let seconds = 0; seconds < 90; seconds += TRAFFIC_STEP_S) {
    traffic.step(seconds, { x, y, yaw: 0, sees: () => true }, [player]);
    for (const bot of traffic.bots) {
      nearestM = Math.min(nearestM, Math.hypot(bot.x - x, bot.y - y) - bot.halfLengthM - player.halfLengthM);
      if (isTouching(bot, player)) hits++;
    }
  }
  traffic.restart();
  expect(hits).toBe(0);
  expect(nearestM).toBeLessThan(6);
});
