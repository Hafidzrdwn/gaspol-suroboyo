import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coatMaterial } from './finish';
import type { Vec3 } from './shapes';

export type Pane = 'front' | 'rear' | 'left' | 'right';

/** Bidang kaca: titik retaknya, arah mendatar, dan arah ke atas. */
export interface PanePlace {
  center: Vec3;
  across: Vec3;
  up: Vec3;
  radiusM: number;
  /** Tebal garis di titik kena. */
  lineM?: number;
}

const GLASS = '#26333d';
const CRACK = '#e3edf0';
/** Pantulannya lebih kuat dari kaca asli, karena ruang di baliknya tidak digambar. */
const GLASS_COAT = { rough: 0.04, mirror: 0.14 } as const;
const RAYS = 11;
const RINGS = [0.22, 0.45, 0.72] as const;
const LINE_M = 0.011;
const GOLDEN_RATIO = 0.618034;
const jitter = (seed: number) => ((seed * GOLDEN_RATIO) % 1) - 0.5;

/** Retak jaring laba-laba dari garis tipis, menebal di titik kena. */
export function crackShape({ center, across, up, radiusM, lineM = LINE_M }: PanePlace): BufferGeometry {
  const [origin, u, v] = [new Vector3(...center), new Vector3(...across), new Vector3(...up)];
  const points: number[] = [];
  const at = (ray: number, share: number) => {
    const seed = (ray % RAYS) * 7 + Math.round(share * 10);
    const angle = (((ray % RAYS) + jitter(seed) * 0.5) / RAYS) * 2 * Math.PI;
    const reach = radiusM * share * (1 + jitter(seed + 3) * 0.3);
    return origin
      .clone()
      .addScaledVector(u, Math.cos(angle) * reach)
      .addScaledVector(v, Math.sin(angle) * reach);
  };
  const side = new Vector3();
  const normal = new Vector3().crossVectors(u, v);
  const line = (from: Vector3, to: Vector3, width: number, endWidth = width) => {
    side.subVectors(to, from).cross(normal).normalize();
    const corner = (p: Vector3, offset: number) => p.clone().addScaledVector(side, offset / 2);
    const quad = [corner(from, -width), corner(from, width), corner(to, endWidth), corner(to, -endWidth)];
    for (const i of [0, 1, 2, 0, 2, 3]) points.push(...quad[i]!.toArray());
  };
  for (let ray = 0; ray < RAYS; ray++) {
    const stops = [0, ...RINGS, ray % 3 === 0 ? 1.15 : 0.9];
    for (let i = 1; i < stops.length; i++) {
      const width = lineM * (1 - (i - 1) / stops.length);
      line(at(ray, stops[i - 1]!), at(ray, stops[i]!), width, width * 0.7);
    }
    for (const [i, ring] of RINGS.entries())
      if ((ray + i) % 4 !== 0) line(at(ray, ring), at(ray + 1, ring), lineM * 0.6);
  }
  const normals = Array.from({ length: points.length / 3 }, () => normal.toArray()).flat();
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(points, 3))
    .setAttribute('normal', new Float32BufferAttribute(normals, 3));
}

const tinted = (geometry: BufferGeometry, hex: string) => {
  const { r, g, b } = new Color(hex);
  const colors = Array.from({ length: geometry.getAttribute('position').count }, () => [r, g, b]).flat();
  const count = colors.length / 3;
  const coats = Array.from({ length: count }, () => [GLASS_COAT.rough, GLASS_COAT.mirror]).flat();
  return geometry
    .setAttribute('color', new Float32BufferAttribute(colors, 3))
    .setAttribute('coat', new Float32BufferAttribute(coats, 2));
};

/** Kaca dan retaknya satu mesh, jadi retak tidak menambah draw call. Yang belum retak diciutkan. */
export class CrackedGlass {
  readonly mesh: Mesh;
  private readonly cracks = new Map<Pane, { start: number; shape: Float32Array }>();

  constructor(glass: BufferGeometry, panes: Record<Pane, PanePlace>, offset: Vec3) {
    const parts = [tinted(glass, GLASS)];
    let start = glass.getAttribute('position').count;
    for (const [pane, place] of Object.entries(panes) as Array<[Pane, PanePlace]>) {
      const crack = crackShape(place);
      parts.push(tinted(crack, CRACK));
      const [x, y, z] = offset;
      const shape = Float32Array.from(crack.clone().translate(-x, -y, -z).getAttribute('position').array);
      this.cracks.set(pane, { start, shape });
      start += shape.length / 3;
    }
    const material = coatMaterial({ emissive: GLASS, emissiveIntensity: 0.25 });
    const [x, y, z] = offset;
    this.mesh = new Mesh(mergeGeometries(parts).translate(-x, -y, -z), material);
    this.mend();
  }

  crack(pane: Pane): void {
    const { start, shape } = this.cracks.get(pane)!;
    this.write(start, shape);
  }

  mend(): void {
    for (const { start, shape } of this.cracks.values()) this.write(start, new Float32Array(shape.length));
  }

  private write(start: number, points: Float32Array): void {
    const position = this.mesh.geometry.getAttribute('position');
    (position.array as Float32Array).set(points, start * 3);
    position.needsUpdate = true;
  }
}
