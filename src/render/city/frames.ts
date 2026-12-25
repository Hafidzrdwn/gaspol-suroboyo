import type { Cell } from '../../world/signArt';
import type { Block, Frame, PartSheet } from './partSheet';

export const moved = (frame: Frame, u: number, v: number): Frame => ({
  ...frame,
  x: frame.x + (frame.along[0] * u + frame.out[0] * v) * 100,
  y: frame.y + (frame.along[1] * u + frame.out[1] * v) * 100,
});

export const flipped = ({ along, out, ...at }: Frame): Frame => ({
  ...at,
  along: [-along[0], -along[1]],
  out: [-out[0], -out[1]],
});

/** Menghadap ke arah `along`, jadi `u` barunya mundur dari jalan. */
export const facingAlong = ({ along, out, ...at }: Frame): Frame => ({
  ...at,
  along: [-out[0], -out[1]],
  out: along,
});

const CLEAR_M = 0.012;

/** Gambar yang sama di keempat sisi balok, diulang tiap `everyM`. */
export function wrap(
  sheet: PartSheet,
  frame: Frame,
  { u, v, z }: Block,
  cell: Cell,
  { glow = 0, everyM = Number.POSITIVE_INFINITY } = {},
): void {
  const left = facingAlong(frame);
  const sides = [
    [frame, u, v[1]],
    [flipped(frame), [-u[1], -u[0]], -v[0]],
    [left, [-v[1], -v[0]], u[1]],
    [flipped(left), v, -u[0]],
  ] as const;
  for (const [side, [from, to], at] of sides) {
    const count = Math.max(1, Math.round((to - from) / everyM));
    const step = (to - from) / count;
    for (let n = 0; n < count; n++)
      sheet.picture(side, { u: [from + n * step, from + (n + 1) * step], v: at + CLEAR_M, z }, cell, {
        glow,
      });
  }
}
