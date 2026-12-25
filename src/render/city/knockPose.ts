import { Matrix4 } from 'three';
import { type Knock, type KnockPlace, placeAlong } from '../../sim/knock';
import type { Solid } from '../../sim/solidProps';
import { breakageOf, type SolidKind } from '../../sim/solidRules';
import { KERB_HEIGHT_M } from '../../world/roadTraits';
import { knockOver, placementMatrix } from '../coords';
import { KINK_M } from './propMaterial';

/** Tiang rebah hampir rata, sisanya tertahan kepala lampunya. */
const LYING_RAD = 1.5;
const ROLL_PER_MS = 1 / 6;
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
  'cart',
  'tent',
  'becak',
  'parkedBike',
]);
const matrix = new Matrix4();

const rubble = new Matrix4().makeScale(RUBBLE.wide, RUBBLE.low, RUBBLE.wide);
const place: KnockPlace = { x: 0, y: 0, up: 0, settled: 0 };

/** Tiang yang rebah diseret apa adanya, yang lain terpental sambil berguling. */
function knocked({ kind, yaw, scale }: Solid, knock: Knock, baseM: number): Matrix4 {
  const { x, y, up, settled } = placeAlong(place, kind, scale, knock);
  placementMatrix(matrix, x, y, yaw, scale);
  matrix.elements[13] = baseM + up;
  const breakage = breakageOf(kind);
  if (breakage === 'shatter') return matrix.multiply(rubble);
  if (breakage === 'topple')
    return knockOver(matrix, knock.lay, LYING_RAD * (knock.wasDown ? 1 : settled ** 2), 0, 0);
  const rolls = 2 * Math.PI * Math.round(knock.speed * ROLL_PER_MS) * settled;
  if (!knock.wasDown) return knockOver(matrix, knock.heading, rolls + (Math.PI / 2) * settled, 0, 0);
  knockOver(matrix, knock.lay, Math.PI / 2, 0, 0);
  return knockOver(matrix, knock.heading, rolls, 0, 0);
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
  return matrix;
}

/** Letak benda sekarang, termasuk saat bengkok, roboh, atau terpental. Matriksnya dipakai ulang. */
export function solidMatrix(solid: Solid): Matrix4 {
  const { kind, x, y, yaw, scale, knock, bend } = solid;
  const baseM = ON_SIDEWALK.has(kind) ? KERB_HEIGHT_M : 0;
  if (knock) return knocked(solid, knock, baseM);
  if (bend) return bent(solid, bend, baseM);
  placementMatrix(matrix, x, y, yaw, scale);
  matrix.elements[13] = baseM;
  return matrix;
}
