import type { MipLevel } from './mipChain';
import type { TreeMesh } from './treeMesh';

/** Empat sisi, lalu tampak atas yang dipakai untuk bayangan palsu. */
export const SIDE_VIEWS = 4;
export const VIEWS = SIDE_VIEWS + 1;
export const FLAT_CELL_PX = 128;
export const FLAT_COLUMNS = 11;

/** Bingkai gambar datar satu bentuk, dalam meter. */
export interface Frame {
  radiusM: number;
  heightM: number;
}

const GAMMA = 1 / 2.2;

export function frameOf({ position }: TreeMesh): Frame {
  let [radius, height] = [0, 0];
  for (let i = 0; i < position.length; i += 3) {
    radius = Math.max(radius, Math.hypot(position[i]!, position[i + 2]!));
    height = Math.max(height, position[i + 1]!);
  }
  return { radiusM: radius * 1.03, heightM: height * 1.02 };
}

/** Tiap titik menjadi piksel mendatar, piksel tegak, dan kedekatan ke mata. */
function project({ position }: TreeMesh, { radiusM, heightM }: Frame, view: number): Float32Array {
  const out = new Float32Array(position.length);
  const angle = (view * Math.PI) / 2;
  const [dx, dz] = [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))];
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = [position[i]!, position[i + 1]!, position[i + 2]!];
    const isTop = view === SIDE_VIEWS;
    const [right, up, near] = isTop
      ? [x, (z / radiusM + 1) / 2, y]
      : [x * dz - z * dx, y / heightM, x * dx + z * dz];
    out[i] = ((right / radiusM + 1) / 2) * FLAT_CELL_PX;
    out[i + 1] = up * FLAT_CELL_PX;
    out[i + 2] = near;
  }
  return out;
}

export interface FlatSheet extends MipLevel {
  cutoff: number;
}

interface Canvas {
  points: Float32Array;
  depth: Float32Array;
  mesh: TreeMesh;
  leaves: MipLevel;
  out: FlatSheet;
  /** Piksel pertama petaknya di `out`. */
  origin: number;
}

/** Rentang piksel yang disentuh tiga titik, dijepit ke petaknya. */
const spanOf = (a: number, b: number, c: number) =>
  [Math.max(0, Math.floor(Math.min(a, b, c))), Math.min(FLAT_CELL_PX, Math.max(a, b, c))] as const;

/** Segitiga bertekstur daun. Bagian yang tembus dan yang di belakang dilewati. */
function fillTriangle({ points, depth, mesh, leaves, out, origin }: Canvas, a: number, b: number, c: number) {
  const { uv, color } = mesh;
  const [ax, ay, az] = [points[a * 3]!, points[a * 3 + 1]!, points[a * 3 + 2]!];
  const [bx, by, bz] = [points[b * 3]! - ax, points[b * 3 + 1]! - ay, points[b * 3 + 2]! - az];
  const [cx, cy, cz] = [points[c * 3]! - ax, points[c * 3 + 1]! - ay, points[c * 3 + 2]! - az];
  const area = bx * cy - by * cx;
  if (Math.abs(area) < 1e-3) return;
  const [au, av] = [uv[a * 2]!, uv[a * 2 + 1]!];
  const [bu, bv, cu, cv] = [uv[b * 2]! - au, uv[b * 2 + 1]! - av, uv[c * 2]! - au, uv[c * 2 + 1]! - av];
  const [red, green, blue] = [0, 1, 2].map((k) => color[a * 3 + k]! ** GAMMA) as [number, number, number];
  const [minX, maxX] = spanOf(ax, ax + bx, ax + cx);
  const [minY, maxY] = spanOf(ay, ay + by, ay + cy);
  const cutoff = out.cutoff * 255;
  for (let y = minY; y < maxY; y++) {
    const py = y + 0.5 - ay;
    for (let x = minX; x < maxX; x++) {
      const px = x + 0.5 - ax;
      const s = (px * cy - py * cx) / area;
      if (s < 0) continue;
      const t = (bx * py - by * px) / area;
      if (t < 0 || s + t > 1) continue;
      const near = az + s * bz + t * cz;
      const spot = y * FLAT_CELL_PX + x;
      if (near <= depth[spot]!) continue;
      const row = ((av + s * bv + t * cv) * leaves.height) | 0;
      const from = (row * leaves.width + (((au + s * bu + t * cu) * leaves.width) | 0)) * 4;
      if (leaves.data[from + 3]! < cutoff) continue;
      depth[spot] = near;
      const at = (origin + y * out.width + x) * 4;
      out.data[at] = Math.min(255, leaves.data[from]! * red);
      out.data[at + 1] = Math.min(255, leaves.data[from + 1]! * green);
      out.data[at + 2] = Math.min(255, leaves.data[from + 2]! * blue);
      out.data[at + 3] = 255;
    }
  }
}

/** Menggambar satu sisi pohon ke petak ke-`cell`, memakai tekstur daun yang sama dengan model penuhnya. */
export function flatten(
  mesh: TreeMesh,
  frame: Frame,
  view: number,
  leaves: MipLevel,
  out: FlatSheet,
  cell: number,
): void {
  const column = cell % FLAT_COLUMNS;
  const canvas: Canvas = {
    points: project(mesh, frame, view),
    depth: new Float32Array(FLAT_CELL_PX * FLAT_CELL_PX).fill(Number.NEGATIVE_INFINITY),
    mesh,
    leaves,
    out,
    origin: (((cell - column) / FLAT_COLUMNS) * out.width + column) * FLAT_CELL_PX,
  };
  const { index } = mesh;
  for (let t = 0; t < index.length; t += 3) fillTriangle(canvas, index[t]!, index[t + 1]!, index[t + 2]!);
}
