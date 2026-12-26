import { type BufferGeometry, Shape, ShapeGeometry } from 'three';
import { bendyPost, painted } from './propShapes';

const POLE_M = 6.2;
const SWAY_M = 0.12;
const RED = '#cf1f2a';
const WHITE = '#f7f5ef';
const LAYER_M = 0.014;
const STEPS = 18;
const CLOTH = { low: 0.95, high: 6, wide: 0.78 } as const;

type Edge = (share: number) => number;
/** Kain melebar di tengah dan meruncing di kedua ujung. */
const hem: Edge = (t) => CLOTH.wide * Math.min(1, 5 * t, 3.2 * (1 - t) + 0.12);
/** Pita merah meliuk dari tiang ke ujung kain dan kembali lagi. */
const wave: Edge = (t) => 0.5 + 0.34 * Math.sin(t * 9.5);

function strip(from: Edge, to: Edge): ReadonlyArray<readonly [number, number]> {
  const shares = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
  const at = (edge: Edge) => (t: number) => [edge(t), CLOTH.low + t * (CLOTH.high - CLOTH.low)] as const;
  return [...shares.map(at(from)), ...shares.toReversed().map(at(to))];
}

/** Dua muka, supaya terbaca dari kedua arah jalan. */
function cloth(points: ReadonlyArray<readonly [number, number]>, layer: number, color: string) {
  return [1, -1].map((side) => {
    const shape = new Shape();
    for (const [i, [x, y]] of points.entries())
      i === 0 ? shape.moveTo(x * side, y) : shape.lineTo(x * side, y);
    const flat = new ShapeGeometry(shape).rotateY(side === 1 ? 0 : Math.PI);
    const geometry = painted(flat.translate(0, 0, side * layer * LAYER_M), color, color, 0, 0.5);
    const [position, traits] = [geometry.getAttribute('position'), geometry.getAttribute('traits')];
    for (let i = 0; i < position.count; i++)
      traits.setX(i, (Math.max(0, position.getX(i)) / CLOTH.wide) * SWAY_M);
    return geometry;
  });
}

/** Umbul-umbul merah putih setinggi tiang, dengan pita bergelombang. */
export const longFlag = (): BufferGeometry[] => [
  ...bendyPost(POLE_M, 0.035, 0.022, 4, '#8d9498'),
  ...cloth(
    strip(() => 0.03, hem),
    1,
    WHITE,
  ),
  ...cloth(
    strip(
      (t) => Math.max(0.03, hem(t) * (wave(t) - 0.2)),
      (t) => Math.max(0.05, hem(t) * (wave(t) + 0.2)),
    ),
    2,
    RED,
  ),
];
