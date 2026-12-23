import { type BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, type Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PropKind } from '../../world/mapFormat';
import { box, loft, rod, type Vec3, warp } from '../vehicles/shapes';

const BARK = '#6b5442';
const LEAF = { dark: '#4F7F45', light: '#6E9A4C' } as const;
const POLE = '#5d666d';
const LAMP = '#fff1cf';

/** Warna rata, atau menanjak dari `low` ke `high` menurut tinggi. `glow` menyala di malam hari. */
export function painted(source: BufferGeometry, low: string, high = low, glow = 0): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const position = geometry.getAttribute('position');
  const [from, to, mixed] = [new Color(low), new Color(high), new Color()];
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    mixed.lerpColors(from, to, (position.getY(i) - min.y) / (max.y - min.y || 1));
    colors.push(mixed.r, mixed.g, mixed.b);
  }
  const traits = Array.from({ length: position.count }, () => [0, glow]).flat();
  geometry.setAttribute('traits', new Float32BufferAttribute(traits, 2));
  return geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
}

const crown = (center: Vec3, radius: number, squash: number) => {
  const wobble = (p: Vector3) => {
    p.multiplyScalar(1 + 0.12 * Math.sin(p.x * 5.1 + p.z * 3.7 + center[0]));
  };
  const blob = warp(new IcosahedronGeometry(radius, 1), wobble);
  return painted(blob.scale(1, squash, 1).translate(...center), LEAF.dark, LEAF.light);
};

const tree = () => [
  painted(rod([0, -0.1, 0], [0.08, 2.6, 0], 0.17, 0.1, 5), BARK),
  crown([0.1, 3.9, 0.1], 1.75, 0.82),
  crown([-0.7, 3.2, -0.6], 1.1, 0.8),
];

function frond(angle: number): BufferGeometry {
  const at = (out: number, y: number, side: number): Vec3 => [
    Math.cos(angle) * out - Math.sin(angle) * side + 0.35,
    y,
    Math.sin(angle) * out + Math.cos(angle) * side,
  ];
  const ring = (out: number, y: number, half: number): Vec3[] => [
    at(out, y - half * 0.7, half),
    at(out, y, 0),
    at(out, y - half * 0.7, -half),
  ];
  return loft([ring(0.05, 6.5, 0.1), ring(1.1, 6.95, 0.34), ring(2.3, 6.1, 0.06)]);
}

const palm = () => [
  painted(rod([0, -0.1, 0], [0.15, 3.4, 0], 0.17, 0.12, 5), BARK),
  painted(rod([0.15, 3.4, 0], [0.35, 6.6, 0], 0.12, 0.1, 5), BARK),
  ...Array.from({ length: 7 }, (_, i) => painted(frond((i / 7) * 2 * Math.PI), LEAF.dark, LEAF.light)),
];

/** Lengan lampu dan muka lampu lalu lintas mengarah ke +X. */
const streetLamp = () => [
  painted(rod([0, -0.1, 0], [0, 6.6, 0], 0.075, 0.05, 5), POLE),
  painted(rod([0, 6.5, 0], [1.5, 6.95, 0], 0.045, 0.035, 4), POLE),
  painted(box([0.6, 0.09, 0.2], [1.65, 6.95, 0]), POLE),
  painted(box([0.5, 0.08, 0.17], [1.66, 6.88, 0]), LAMP, LAMP, 3),
];

const trafficLight = () => [
  painted(rod([0, -0.1, 0], [0, 3.6, 0], 0.06, 0.05, 5), POLE),
  painted(box([0.2, 0.95, 0.32], [0.05, 3.3, 0]), '#23282d'),
  ...['#c8372d', '#ffc233', '#3f9a5f'].map((color, i) =>
    painted(box([0.03, 0.2, 0.2], [0.16, 3.6 - i * 0.29, 0]), color, color, i === 2 ? 2 : 0.1),
  ),
];

const SHAPES: Partial<Record<PropKind, () => BufferGeometry[]>> = { tree, palm, streetLamp, trafficLight };
/** Goyangan pucuk dalam meter. Batang bawah diam. */
const SWAY_M: Partial<Record<PropKind, number>> = { tree: 0.09, palm: 0.16 };

function addSway(shape: BufferGeometry, topM: number): void {
  const position = shape.getAttribute('position');
  shape.computeBoundingBox();
  const height = shape.boundingBox!.max.y;
  const traits = shape.getAttribute('traits');
  for (let i = 0; i < position.count; i++) {
    traits.setX(i, topM * Math.max(0, position.getY(i) / height) ** 2);
  }
}

/** `null` untuk jenis yang belum dipakai data peta. */
export function buildPropShape(kind: PropKind): BufferGeometry | null {
  const parts = SHAPES[kind]?.();
  if (!parts) return null;
  const shape = mergeGeometries(parts);
  addSway(shape, SWAY_M[kind] ?? 0);
  return shape;
}
