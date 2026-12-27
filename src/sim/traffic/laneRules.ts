/** Aturan lajur dan arah yang dipakai bersama oleh pembuat peta dan lalu lintas. */
export interface LaneLayout {
  lanes: number;
  /** Satu arah selalu berjalan dari titik pertama ke titik terakhir. */
  oneway: boolean;
}

export interface Turns {
  left: boolean;
  straight: boolean;
  right: boolean;
}
export type Side = keyof Turns;

const STRAIGHT_RAD = (40 * Math.PI) / 180;
const U_TURN_RAD = (150 * Math.PI) / 180;

/** Lajur untuk arah titik pertama ke terakhir, selalu di sisi kiri. Lajur ganjil diberikan ke arah ini. */
export const forwardLanes = ({ oneway, lanes }: LaneLayout) => (oneway ? lanes : Math.ceil(lanes / 2));

/** Jumlah lajur yang datang lewat ujung akhir (`atEnd`) atau ujung awal jalan. */
export const lanesInto = (road: LaneLayout, atEnd: boolean) =>
  atEnd ? forwardLanes(road) : road.lanes - forwardLanes(road);

/** Selisih arah antara -PI dan PI, positif ke kiri. */
export const turnAngle = (heading: number, exit: number) =>
  Math.atan2(Math.sin(exit - heading), Math.cos(exit - heading));

/** Belokan untuk pindah dari `heading` ke `exit`. Putar balik menghasilkan `null`. */
export function turnTo(heading: number, exit: number): Side | null {
  const turn = turnAngle(heading, exit);
  if (Math.abs(turn) <= STRAIGHT_RAD) return 'straight';
  if (Math.abs(turn) >= U_TURN_RAD) return null;
  return turn > 0 ? 'left' : 'right';
}

/** Lajur tepi boleh berbelok, lajur tengah lurus. Tanpa arah lurus, lajur dibagi dua. Lajur 0 paling kiri. */
export function turnsOfLane(lane: number, lanes: number, all: Turns): Turns {
  if (lanes === 1) return all;
  const [isLeft, isRight] = [lane === 0, lane === lanes - 1];
  if (all.straight) return { left: all.left && isLeft, straight: true, right: all.right && isRight };
  if (!all.left || !all.right) return all;
  return { left: lane < lanes / 2, straight: false, right: lane >= lanes / 2 };
}
