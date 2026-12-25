import { Box3, type BufferAttribute, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { clamp } from '../../sim/math';

/** Panel lebar dipecah sekecil ini, supaya ada titik yang bisa ditekuk. */
const PANEL_EDGE_M = 0.3;
/** Penyok bertumpuk tidak lebih dalam dari ini. */
const DEEPEST_M = 0.4;
/** Benturan mengarah ke garis tengah kendaraan, sejauh ini dari ujungnya. */
const CORE_INSET_M = 0.6;
/** Kaca dan atap tidak ikut penyok. */
const FADE_Y = { from: 0.92, to: 1.25 } as const;
/** Dalam dan lebarnya penyok menurut kelas kendaraan dan tingkat benturan. */
export const DENT = {
  bike: { hard: { depthM: 0.07, reachM: 0.45 }, severe: { depthM: 0.15, reachM: 0.7 } },
  car: { hard: { depthM: 0.17, reachM: 0.75 }, severe: { depthM: 0.36, reachM: 1.15 } },
} as const;
const CRUMPLE = { least: 0.55, spread: 0.45 } as const;
/** Cat terkelupas di bagian yang tertekan lebih dari ini. */
const SCUFFED_SHARE = 0.3;

type Corner = readonly [x: number, y: number, z: number];
const gapM = (p: Corner, q: Corner) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

/** Membelah sisi terpanjang sampai cukup pendek. Segitiga bertetangga membelah sisi yang sama di titik yang sama. */
function split(p: Corner, q: Corner, r: Corner, out: number[]): void {
  const [pq, qr, rp] = [gapM(p, q), gapM(q, r), gapM(r, p)];
  const longest = Math.max(pq, qr, rp);
  if (longest <= PANEL_EDGE_M) out.push(...p, ...q, ...r);
  else if (longest === pq) {
    const middle: Corner = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    split(p, middle, r, out);
    split(middle, q, r, out);
  } else if (longest === qr) split(q, r, p, out);
  else split(r, p, q, out);
}

export function splitPanels(source: BufferGeometry): BufferGeometry {
  const position = (source.index ? source.toNonIndexed() : source).getAttribute('position');
  const cornerAt = (i: number): Corner => [position.getX(i), position.getY(i), position.getZ(i)];
  const points: number[] = [];
  for (let i = 0; i < position.count; i += 3) split(cornerAt(i), cornerAt(i + 1), cornerAt(i + 2), points);
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

interface Panel {
  position: BufferAttribute;
  normal: BufferAttribute;
  restPosition: Float32Array;
  restNormal: Float32Array;
  /** Letak titik nol mesh di badan kendaraan. */
  offset: Vector3;
  /** 1 untuk titik yang boleh ditekuk. */
  soft: Uint8Array;
}

/** Lipatan plat 0 sampai 2. Bergelombang mulus, jadi titik berimpit bergeser bersama dan segitiga tipis tidak pecah. */
const crumpleAt = (x: number, y: number, z: number) =>
  1 + 0.6 * Math.sin(x * 11 + y * 7 + z * 4) + 0.4 * Math.sin(y * 23 - x * 17 + z * 21);

const [a, b, c, edge] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [from, inward, rest, moved] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** Menekuk titik bodi di sekitar tempat kena. Semua titik dalam koordinat kendaraan. */
export class Dents {
  private readonly panels: Panel[] = [];
  private readonly bounds = new Box3();
  private isDented = false;
  /** Segitiga bodi yang catnya terkelupas. */
  private readonly scuffed = new Set<number>();

  /** Geometrinya harus tanpa indeks. */
  add(geometry: BufferGeometry, offset = new Vector3(), isSoft = (_vertex: number) => true): void {
    const position = geometry.getAttribute('position') as BufferAttribute;
    const normal = geometry.getAttribute('normal') as BufferAttribute;
    const restPosition = Float32Array.from(position.array);
    const restNormal = Float32Array.from(normal.array);
    const soft = Uint8Array.from({ length: position.count }, (_, i) => Number(isSoft(i)));
    this.panels.push({ position, normal, restPosition, restNormal, offset, soft });
    for (let i = 0; i < position.count; i++)
      if (soft[i]) this.bounds.expandByPoint(a.fromBufferAttribute(position, i).add(offset));
  }

  hit(aheadM: number, leftM: number, depthM: number, reachM: number): void {
    const { min, max } = this.bounds;
    from.set(clamp(aheadM, min.x, max.x), 0, clamp(-leftM, min.z, max.z));
    const core = clamp(from.x, min.x + CORE_INSET_M, max.x - CORE_INSET_M);
    inward.set(core - from.x, 0, -from.z).normalize();
    for (const panel of this.panels) this.press(panel, depthM, reachM);
    this.isDented = true;
  }

  isScuffed(face: number): boolean {
    return this.scuffed.has(face);
  }

  reset(): void {
    if (!this.isDented) return;
    this.isDented = false;
    this.scuffed.clear();
    for (const { position, normal, restPosition, restNormal } of this.panels) {
      position.copyArray(restPosition).needsUpdate = true;
      normal.copyArray(restNormal).needsUpdate = true;
    }
  }

  private press(panel: Panel, depthM: number, reachM: number): void {
    const { position, normal, restPosition, offset, soft } = panel;
    const [nearX, nearZ] = [from.x - offset.x, from.z - offset.z];
    for (let first = 0; first < position.count; first += 3) {
      // Sebagian besar bodi jauh dari titik kena, jadi dilewati sebelum dihitung lebih jauh.
      if (Math.abs(restPosition[first * 3]! - nearX) > reachM + PANEL_EDGE_M) continue;
      if (Math.abs(restPosition[first * 3 + 2]! - nearZ) > reachM + PANEL_EDGE_M) continue;
      let deepest = 0;
      for (let i = first; i < first + 3; i++)
        if (soft[i]) deepest = Math.max(deepest, pushIn(panel, i, depthM, reachM));
      if (deepest === 0) continue;
      flatten(position, normal, first);
      if (panel === this.panels[0] && deepest > SCUFFED_SHARE) this.scuffed.add(first / 3);
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}

/** Menekan satu titik ke dalam. Mengembalikan 0 kalau di luar jangkauan, 1 kalau tepat di titik kena. */
function pushIn(
  { position, restPosition, offset }: Panel,
  i: number,
  depthM: number,
  reachM: number,
): number {
  rest.fromArray(restPosition, i * 3).add(offset);
  const share = 1 - Math.hypot(rest.x - from.x, rest.z - from.z) / reachM;
  const low = 1 - clamp((rest.y - FADE_Y.from) / (FADE_Y.to - FADE_Y.from), 0, 1);
  if (share <= 0 || low === 0) return 0;
  const crumple = CRUMPLE.least + CRUMPLE.spread * crumpleAt(rest.x, rest.y, rest.z);
  const soft = share * share * (3 - 2 * share) * low;
  moved.fromBufferAttribute(position, i).add(offset).sub(rest);
  moved.addScaledVector(inward, depthM * soft * crumple).clampLength(0, DEEPEST_M);
  moved.add(rest).sub(offset);
  position.setXYZ(i, moved.x, moved.y, moved.z);
  return soft;
}

/** Arah permukaan satu segitiga setelah titiknya bergeser. */
function flatten(position: BufferAttribute, normal: BufferAttribute, first: number): void {
  a.fromBufferAttribute(position, first);
  b.fromBufferAttribute(position, first + 1).sub(a);
  c.fromBufferAttribute(position, first + 2).sub(a);
  edge.crossVectors(b, c).normalize();
  for (let i = first; i < first + 3; i++) normal.setXYZ(i, edge.x, edge.y, edge.z);
}
