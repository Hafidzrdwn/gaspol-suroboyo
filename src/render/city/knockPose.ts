import { Matrix4 } from 'three';
import type { Solid, SolidKind } from '../../sim/solidProps';
import { KERB_HEIGHT_M } from '../../world/roadTraits';
import { knockOver, placementMatrix } from '../coords';

const TOPPLE_S = 0.5;
/** Tiang rebah hampir rata, sisanya tertahan kepala lampunya. */
const LYING_RAD = 1.5;
const GRAVITY = 9.81;
const MAX_THROW_MS = 16;
const RESTING_UP_M = 0.16;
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

/** Terpental melengkung sambil berguling, lalu tergeletak. */
function thrown(out: Matrix4, { heading, speed, ageS }: NonNullable<Solid['knock']>): Matrix4 {
  const launch = Math.min(speed, MAX_THROW_MS);
  const rise = 1.5 + launch * 0.22;
  const flightS = (2 * rise) / GRAVITY;
  const t = Math.min(ageS, flightS);
  const spin = Math.PI / 2 + 2 * Math.PI * Math.round(launch / 6);
  const settled = t / flightS;
  const up = rise * t - (GRAVITY * t * t) / 2 + RESTING_UP_M * settled;
  return knockOver(out, heading, spin * settled, launch * t, up);
}

/** Letak benda sekarang, termasuk saat roboh atau terpental. Matriksnya dipakai ulang. */
export function solidMatrix({ kind, x, y, yaw, scale, knock }: Solid): Matrix4 {
  placementMatrix(matrix, x, y, yaw, scale);
  if (ON_SIDEWALK.has(kind)) matrix.elements[13] = KERB_HEIGHT_M;
  if (!knock) return matrix;
  if (kind === 'cone') return thrown(matrix, knock);
  return knockOver(matrix, knock.heading, LYING_RAD * Math.min(1, knock.ageS / TOPPLE_S) ** 2, 0, 0);
}
