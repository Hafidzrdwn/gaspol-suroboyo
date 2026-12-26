import { type BufferGeometry, Matrix4 } from 'three';
import { createPlace, type Knock, placeAlong } from '../../sim/knock';
import type { Solid } from '../../sim/solidProps';
import { breakageOf, type SolidKind } from '../../sim/solidRules';
import { KERB_HEIGHT_M } from '../../world/roadTraits';
import { knockOver, placementMatrix } from '../coords';
import { KINK_M } from './propMaterial';

const LYING_RAD = Math.PI / 2;
/** Titik yang lebih rapat dari ini cukup dihitung sekali. */
const HULL_STEP_M = 0.02;
/** Dibaca shader sebagai "tiang ini bengkok". Terlalu kecil untuk mengubah letaknya. */
const BENT_FLAG = 1e-7;
/** Pot pecah tinggal tatakan dan tanahnya. */
const RUBBLE = { low: 0.16, wide: 1.2 } as const;
/** Selalu dipasang di trotoar yang ditinggikan. Bentuk untuk kampung dan taman sudah diturunkan sendiri. */
const ON_SIDEWALK: ReadonlySet<SolidKind> = new Set([
  'cone',
  'bench',
  'bin',
  'planter',
  'bollard',
  'barrier',
  'waterBarrier',
  'fence',
  'yardWall',
  'cart',
  'tent',
  'becak',
  'parkedBike',
  'railing',
  'parapet',
]);
const matrix = new Matrix4();

const rubble = new Matrix4().makeScale(RUBBLE.wide, RUBBLE.low, RUBBLE.wide);
const place = createPlace();

/** Titik-titik bentuk tanpa yang berimpit: x, y, z berurutan. */
export type Hull = Float32Array;

export function hullOf(geometry: BufferGeometry): Hull {
  const position = geometry.getAttribute('position');
  const points = new Map<string, readonly number[]>();
  for (let i = 0; i < position.count; i++) {
    const point = [position.getX(i), position.getY(i), position.getZ(i)];
    points.set(point.map((value) => Math.round(value / HULL_STEP_M)).join(), point);
  }
  return Float32Array.from([...points.values()].flat());
}

/** Titik terendah benda setelah dimiringkan, dari titik nolnya. */
function lowestOf(hull: Hull, { elements }: Matrix4): number {
  let lowest = Number.POSITIVE_INFINITY;
  for (let i = 0; i < hull.length; i += 3) {
    const y = elements[1]! * hull[i]! + elements[5]! * hull[i + 1]! + elements[9]! * hull[i + 2]!;
    if (y < lowest) lowest = y;
  }
  return lowest;
}

/** Kaki tiang tertanam sedikit di bawah tanah. */
function footOf(hull: Hull): number {
  let foot = 0;
  for (let i = 1; i < hull.length; i += 3) foot = Math.min(foot, hull[i]!);
  return foot;
}

/** Rebah ke satu sisi sambil terseret. Selalu bertumpu di titik terbawahnya, jadi tidak menembus tanah. */
function knocked({ kind, yaw, scale }: Solid, knock: Knock, baseM: number, hull: Hull): Matrix4 {
  const { x, y, ground, hop, turn, fallen } = placeAlong(place, kind, knock);
  placementMatrix(matrix, x, y, yaw + turn, scale);
  if (breakageOf(kind) === 'shatter') matrix.multiply(rubble);
  else knockOver(matrix, knock.lay + turn, LYING_RAD * fallen, 0, 0);
  const foot = baseM + footOf(hull) * scale;
  matrix.elements[13] = foot + (ground + hop - foot) * fallen - lowestOf(hull, matrix);
  return matrix;
}

/** Tekukannya di `KINK_M`, bukan di tanah. Bagian bawahnya ditegakkan lagi oleh shader. */
function bent({ x, y, yaw, scale }: Solid, { heading, rad }: NonNullable<Solid['bend']>, baseM: number) {
  placementMatrix(matrix, x, y, yaw, scale);
  knockOver(matrix, heading, rad, 0, 0);
  const kink = KINK_M * scale;
  const { elements } = matrix;
  elements[12]! -= elements[4]! * KINK_M;
  elements[13] = baseM + kink - elements[5]! * KINK_M;
  elements[14]! -= elements[6]! * KINK_M;
  elements[3] = BENT_FLAG;
  return matrix;
}

/** Letak benda sekarang, termasuk saat bengkok atau roboh. Matriksnya dipakai ulang. */
export function solidMatrix(solid: Solid, hull: Hull): Matrix4 {
  const { kind, x, y, yaw, scale, knock, bend } = solid;
  const baseM = ON_SIDEWALK.has(kind) ? KERB_HEIGHT_M : 0;
  if (knock) return knocked(solid, knock, baseM, hull);
  if (bend) return bent(solid, bend, baseM);
  placementMatrix(matrix, x, y, yaw, scale);
  matrix.elements[13] = baseM;
  return matrix;
}
