import type { FacadeKind } from '../../world/facades';
import { FLOOR_M } from '../../world/facades';
import type { Front } from './facadeParts';

const WHITE = 29;
const SHADE = 11;
/** Kanopi beton yang menaungi trotoar di depan toko. */
const CANOPY = { deepM: 1.6, shallowM: 0.32, z: [3.12, 3.32] } as const;
/** Tinggi ambang atas dan bawah jendela di dalam satu lantai. */
const SILL_M = 0.52;
const HEAD_M = 2.78;
const TOWER = { minFrontM: 9, widthM: 2.7, share: 0.26, depthM: 0.3, aboveM: 2.3 } as const;
const PEDIMENT_MIN_M = 7;

type Span = readonly [from: number, to: number];

const upperFloors = ({ floors }: Front) => Array.from({ length: Math.max(0, floors - 1) }, (_, i) => i + 1);

function band({ frame, sheets, length }: Front, z: Span, depth: number, tint = WHITE, u: Span = [0, length]) {
  sheets.trim.block(frame, { u, v: [0, depth], z }, tint);
}

function canopy(front: Front): void {
  const { frame, far, length, hasRoom } = front;
  const depth = hasRoom ? CANOPY.deepM : CANOPY.shallowM;
  far.trim.block(frame, { u: [0, length], v: [0, depth], z: CANOPY.z }, WHITE);
  band(front, [CANOPY.z[1], CANOPY.z[1] + 0.12], depth - 0.12, SHADE);
}

/** Puncak bertingkat di tengah, dengan tiang bendera. */
function pediment({ frame, far, length, height }: Front): void {
  if (length < PEDIMENT_MIN_M) return;
  const middle = length / 2;
  for (const [half, low, high] of [
    [Math.min(3.4, length * 0.26), 0.3, 1],
    [Math.min(2.2, length * 0.17), 1, 1.6],
  ] as const) {
    const u = [middle - half, middle + half] as const;
    far.trim.block(frame, { u, v: [-0.25, 0.2], z: [height + low, height + high] }, WHITE, true);
  }
  far.metal.block(
    frame,
    { u: [middle - 0.04, middle + 0.04], v: [-0.06, 0.02], z: [height + 1.6, height + 4.4] },
    SHADE,
    true,
  );
}

/** Menara tangga di ujung muka gedung, puncaknya pelat bertumpuk yang makin kecil. */
function stairTower({ frame, far, length, height, tint }: Front, atEnd: boolean): void {
  const width = Math.min(TOWER.widthM, length * TOWER.share);
  const start = atEnd ? length - width : 0;
  const top = height + TOWER.aboveM;
  const { depthM } = TOWER;
  const part = (inset: number, z: Span, color: number) =>
    far.trim.block(
      frame,
      { u: [start + inset, start + width - inset], v: [inset - 1.6, depthM - inset], z },
      color,
      true,
    );
  far.trim.block(frame, { u: [start, start + width], v: [-1.6, depthM], z: [CANOPY.z[1], top] }, tint, true);
  for (const [n, rise] of [0, 0.34, 0.68].entries()) {
    part(-0.28 + n * 0.22, [top + rise, top + rise + 0.14], WHITE);
    part(0.1 + n * 0.22, [top + rise + 0.14, top + rise + 0.34], SHADE);
  }
  for (const share of [0.3, 0.5, 0.7]) {
    const at = start + width * share;
    const u = [at - 0.08, at + 0.08] as const;
    far.trim.block(frame, { u, v: [depthM, depthM + 0.12], z: [height - 1.6, top - 0.25] }, WHITE);
  }
}

/** Sirip tegak yang menembus garis atap. */
function fins({ frame, sheets, length, height, columns }: Front): void {
  for (let n = 0; n <= columns; n++) {
    const at = Math.min(length - 0.14, Math.max(0.14, (n / columns) * length));
    const u = [at - 0.14, at + 0.14] as const;
    sheets.trim.block(frame, { u, v: [0, 0.3], z: [CANOPY.z[1], height + 0.55] }, WHITE);
  }
}

/** Muka toko lama Tunjungan: kanopi beton menerus, garis mendatar tebal, tanpa daun jendela. */
export const HERITAGE_FRONTS: Record<Extract<FacadeKind, 'colonial' | 'artDeco'>, (front: Front) => void> = {
  colonial(front) {
    canopy(front);
    for (const floor of upperFloors(front)) {
      const base = floor * FLOOR_M;
      band(front, [base + SILL_M - 0.16, base + SILL_M], 0.16);
      band(front, [base + HEAD_M, base + HEAD_M + 0.12], 0.34);
    }
    band(front, [front.height - 0.12, front.height + 0.3], 0.42);
    pediment(front);
  },
  artDeco(front) {
    const { height, length, random } = front;
    canopy(front);
    const hasTower = length > TOWER.minFrontM && random(1) < 0.55;
    if (hasTower) stairTower(front, random(2) < 0.5);
    else fins(front);
    for (const floor of upperFloors(front)) {
      const base = floor * FLOOR_M;
      band(front, [base + HEAD_M, base + HEAD_M + 0.14], 0.26);
      if (hasTower) band(front, [base + SILL_M - 0.3, base + SILL_M - 0.02], 0.1, SHADE);
    }
    band(front, [height - 0.1, height + 0.45], 0.2);
  },
};
