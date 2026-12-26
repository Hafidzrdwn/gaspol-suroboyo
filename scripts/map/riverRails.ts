import type { Wall } from './colliders';
import { distance, lerpPoint } from './geometry';
import type { RoadIndex } from './junctions';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import type { Deck } from './river';
import { frameAlong, offsetLine } from './roadLine';
import { type FlatArea, isInAny } from './water';

export const RAIL_PIECE_M = 1.6;
const SAMPLE_M = 0.8;
/** Letak pagar dari tepi lantai jembatan, dan dari bibir tanggul. */
const DECK_INSET_M = 0.16;
const SHORE_INSET_M = 0.18;
const ROAD_GAP_M = 0.2;
/** Lebih jauh dari jalan, tepi sungai hanya berbibir beton. */
const STREET_NEAR_M = 9;
const LEAST_M = 0.5;
/** Pilar krem di Jembatan Pemuda berdiri tiap lima ruas. */
const PILLAR_EVERY = 5;

type Style = 'red' | 'pipes' | 'blue' | 'pemuda' | 'low';
/** Merah dari Jembatan Merah dan Jalan Ambengan. Yang lain dari foto jembatannya sendiri. */
const DECK_STYLE: Readonly<Record<string, Style>> = {
  'Jalan Pemuda': 'pemuda',
  'Jalan Yos Sudarso': 'blue',
  'Jalan Plaza Boulevard': 'pipes',
};
const SHORE_PIPES = new Set(['Jalan Pemuda', 'Jalan Yos Sudarso', 'Jalan Plaza Boulevard']);
/** Lampu di jembatan yang ada fotonya. */
const DECK_LAMPS: Readonly<Record<string, number>> = { 'Jalan Yos Sudarso': 2, 'Jalan Plaza Boulevard': 0 };
const LAMP = { everyM: 14, insetM: 0.55 } as const;

function standPiece(placer: PropPlacer, style: Style, p: Point, heading: number, n: number): void {
  if (style === 'pemuda') placer.stand('parapet', n % PILLAR_EVERY === 0 ? 1 : 0, p, heading);
  else if (style === 'low') placer.stand('parapet', 2, p, heading);
  else placer.stand('railing', style === 'red' ? 0 : style === 'pipes' ? 1 : 2, p, heading);
}

/** Potongan garis yang diterima `accept`, disambung lagi menjadi garis panjang. */
function keptRuns(line: readonly Point[], accept: (p: Point) => boolean): Point[][] {
  const runs: Point[][] = [];
  let run: Point[] = [];
  const close = () => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  line.slice(1).forEach((b, i) => {
    const a = line[i]!;
    const steps = Math.max(1, Math.ceil(distance(a, b) / SAMPLE_M));
    for (let n = 0; n < steps; n++) {
      const [from, to] = [lerpPoint(a, b, n / steps), lerpPoint(a, b, (n + 1) / steps)];
      if (!accept(lerpPoint(from, to, 0.5))) {
        close();
        continue;
      }
      if (run.length === 0) run.push(from);
      run.push(to);
    }
  });
  close();
  return runs;
}

/** Ruas berjajar rapat. Yang terakhir sedikit menindih, jadi tidak pernah ada celah. */
function standAlong(placer: PropPlacer, run: readonly Point[], styleAt: (p: Point) => Style): void {
  const length = run.slice(1).reduce((sum, p, i) => sum + distance(run[i]!, p), 0);
  if (length < LEAST_M) return;
  const pieces = Math.ceil(length / RAIL_PIECE_M);
  for (let n = 0; n < pieces; n++) {
    const middle =
      pieces === 1 ? length / 2 : RAIL_PIECE_M / 2 + (n * (length - RAIL_PIECE_M)) / (pieces - 1);
    const [a, b] = [middle - RAIL_PIECE_M / 2, middle + RAIL_PIECE_M / 2].map(
      (along) => frameAlong(run, Math.min(length, Math.max(0, along))).at,
    ) as [Point, Point];
    const p = lerpPoint(a, b, 0.5);
    standPiece(placer, styleAt(p), p, Math.atan2(b[1] - a[1], b[0] - a[0]), n);
  }
}

function addDeckLamps({ edge, line, halfM }: Deck, placer: PropPlacer): void {
  const form = DECK_LAMPS[edge.name];
  if (form === undefined) return;
  for (const side of [1, -1]) {
    const rail = offsetLine(line, side * (halfM - LAMP.insetM));
    const length = rail.slice(1).reduce((sum, p, i) => sum + distance(rail[i]!, p), 0);
    for (let along = LAMP.everyM / 2; along < length; along += LAMP.everyM) {
      const { at, heading } = frameAlong(rail, along);
      placer.stand('gardenLamp', form, at, heading);
    }
  }
}

/** Garis tepi yang bersambung digabung lagi dari ruas-ruasnya. */
function linesOf(shores: readonly Wall[]): Point[][] {
  const lines: Point[][] = [];
  for (const [a, b] of shores) {
    const last = lines.at(-1);
    if (last && distance(last.at(-1)!, a) < 1e-6) last.push(b);
    else lines.push([a, b]);
  }
  return lines;
}

/** Pagar di kedua sisi jembatan dan di sepanjang tepi sungai. Dipasang sebelum benda lain. */
export function addRiverRails(
  { decks, shores }: { decks: readonly Deck[]; shores: readonly Wall[] },
  roads: RoadIndex,
  placer: PropPlacer,
): void {
  const areaOf = ({ area }: Deck): FlatArea => area;
  for (const deck of decks) {
    const others = decks.filter((other) => other !== deck).map(areaOf);
    const isOpen = (p: Point) => roads.clearance(p, 10) >= ROAD_GAP_M && !isInAny(p, others);
    const style = DECK_STYLE[deck.edge.name] ?? 'red';
    for (const side of [1, -1])
      for (const run of keptRuns(offsetLine(deck.line, side * (deck.halfM - DECK_INSET_M)), isOpen))
        standAlong(placer, run, () => style);
    addDeckLamps(deck, placer);
  }
  const covers = decks.map(areaOf);
  const styleAt = (p: Point): Style => {
    const street = roads.nearest(p, STREET_NEAR_M + 7, ({ cls }) => cls !== 'service')?.edge;
    if (!street || roads.clearance(p, STREET_NEAR_M + 7) > STREET_NEAR_M) return 'low';
    return SHORE_PIPES.has(street.name) ? 'pipes' : 'red';
  };
  for (const line of linesOf(shores)) {
    const inland = offsetLine(line, -SHORE_INSET_M);
    const isOpen = (p: Point) => !isInAny(p, covers) && roads.clearance(p, 10) >= ROAD_GAP_M;
    for (const run of keptRuns(inland, isOpen)) standAlong(placer, run, styleAt);
  }
}
