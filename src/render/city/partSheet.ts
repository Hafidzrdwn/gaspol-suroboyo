import type { DecodedMesh } from '../../world/decodeChunk';
import type { Cell } from '../../world/signArt';

type Span = readonly [from: number, to: number];

/** Sumbu tempel di dinding atau atap: sepanjang, keluar, dan ke atas. Titik asal dalam sentimeter. */
export interface Frame {
  x: number;
  y: number;
  along: readonly [x: number, y: number];
  out: readonly [x: number, y: number];
}

/** Ukuran dalam meter menurut `Frame`. */
export interface Block {
  u: Span;
  v: Span;
  z: Span;
}

const CM = 100;
/** Letak di lembar gambar disimpan dalam seperdelapan piksel. */
export const TEXEL_STEP = 8;
const INT8 = 127;

/** Mengumpulkan ornamen gedung menjadi satu mesh dengan bentuk data yang sama seperti isi peta. */
export class PartSheet {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly tint: number[] = [];
  private readonly index: number[] = [];
  private readonly way: number[] = [];

  /** Balok tanpa sisi belakang, kecuali `isFree` karena berdiri sendiri. */
  block(frame: Frame, { u, v, z }: Block, tint: number, isFree = false): void {
    const [[u0, u1], [v0, v1], [z0, z1]] = [u, v, z];
    const face = (normal: readonly number[], ...corners: ReadonlyArray<readonly number[]>) =>
      this.face(frame, normal, corners, tint);
    face([0, 1, 0], [u0, v1, z0], [u1, v1, z0], [u1, v1, z1], [u0, v1, z1]);
    face([-1, 0, 0], [u0, v0, z0], [u0, v1, z0], [u0, v1, z1], [u0, v0, z1]);
    face([1, 0, 0], [u1, v1, z0], [u1, v0, z0], [u1, v0, z1], [u1, v1, z1]);
    face([0, 0, 1], [u0, v1, z1], [u1, v1, z1], [u1, v0, z1], [u0, v0, z1]);
    face([0, 0, -1], [u0, v0, z0], [u1, v0, z0], [u1, v1, z0], [u0, v1, z0]);
    if (isFree) face([0, -1, 0], [u1, v0, z0], [u0, v0, z0], [u0, v0, z1], [u1, v0, z1]);
  }

  /** Kanopi miring setebal lembaran, dari `high` di dinding turun ke `low` di ujungnya. */
  awning(frame: Frame, u: Span, depth: number, low: number, high: number, tint: number): void {
    const length = Math.hypot(depth, high - low);
    const [lean, rise] = [(high - low) / length, depth / length];
    const slope = [
      [u[0], depth, low],
      [u[1], depth, low],
      [u[1], 0, high],
      [u[0], 0, high],
    ];
    this.face(frame, [0, lean, rise], slope, tint);
    this.face(frame, [0, -lean, -rise], slope.toReversed(), tint);
    this.block(frame, { u, v: [depth - 0.04, depth], z: [low - 0.18, low] }, tint, true);
  }

  /** Bidang bergambar yang menghadap keluar. `isTurned` untuk tulisan yang dibaca dari atas ke bawah. */
  picture(
    frame: Frame,
    { u, v, z }: { u: Span; v: number; z: Span },
    cell: Cell,
    { glow = 0, order = 0, isTurned = false } = {},
  ): void {
    const corners = [
      [u[0], v, z[0]],
      [u[1], v, z[0]],
      [u[1], v, z[1]],
      [u[0], v, z[1]],
    ];
    this.face(frame, [0, 1, 0], corners, 0);
    this.paint(cell, glow, order, isTurned);
  }

  /** Bidang bergambar yang menghadap ke bawah. */
  ceiling(frame: Frame, { u, v, z }: { u: Span; v: Span; z: number }, cell: Cell, glow: number): void {
    const corners = [
      [u[0], v[0], z],
      [u[1], v[0], z],
      [u[1], v[1], z],
      [u[0], v[1], z],
    ];
    // Miring ke luar supaya ikut terang oleh langit, seperti plafon putih yang memantulkan lantai.
    this.face(frame, [0, 0.7, -0.7], corners, 0);
    this.paint(cell, glow);
  }

  private paint(cell: Cell, glow: number, order = 0, isTurned = false): void {
    const [left, right] = [cell.x + 0.5, cell.x + cell.w - 0.5];
    const [top, bottom] = [cell.y + 0.5, cell.y + cell.h - 0.5];
    const upright = [left, bottom, right, bottom, right, top, left, top];
    const texels = isTurned ? [right, bottom, right, top, left, top, left, bottom] : upright;
    for (let i = 0; i < texels.length; i += 2)
      this.way.push(texels[i]! * TEXEL_STEP, texels[i + 1]! * TEXEL_STEP, glow, order);
  }

  /** Kawat tipis di bidang tegak, dari titik (u, z) ke titik berikutnya. */
  wire(frame: Frame, from: Span, to: Span, thick: number, tint: number): void {
    const corners = [
      [from[0], 0, from[1]],
      [to[0], 0, to[1]],
      [to[0], 0, to[1] + thick],
      [from[0], 0, from[1] + thick],
    ];
    this.cloth(frame, corners, tint);
  }

  /** Lembaran tipis yang terlihat dari dua sisi. */
  cloth(frame: Frame, corners: ReadonlyArray<readonly number[]>, tint: number): void {
    this.face(frame, [0, 1, 0], corners, tint);
    this.face(frame, [0, -1, 0], corners.toReversed(), tint);
  }

  /** Bidang bercahaya yang terbaca dari kedua arah. */
  glowing(frame: Frame, corners: ReadonlyArray<readonly number[]>, cell: Cell, glow: number): void {
    this.face(frame, [0, 1, 0], corners, 0);
    this.paint(cell, glow);
    this.face(frame, [0, -1, 0], corners.toReversed(), 0);
    this.paint(cell, glow);
  }

  drum(frame: Frame, radius: number, z: Span, tint: number, sides = 8): void {
    const rim = Array.from({ length: sides }, (_, i) => {
      const angle = ((i + 0.5) / sides) * 2 * Math.PI;
      return [Math.cos(angle), Math.sin(angle)] as const;
    });
    for (const [i, [cx, cy]] of rim.entries()) {
      const [nx, ny] = rim[(i + 1) % sides]!;
      const a = [cx * radius, cy * radius];
      const b = [nx * radius, ny * radius];
      const wall = [b, a, a, b].map((p, n) => [...p, z[n < 2 ? 0 : 1]!]);
      this.face(frame, [(cx + nx) / 2, (cy + ny) / 2, 0], wall, tint);
      if (i % 2 === 0) {
        const [fx, fy] = rim[(i + 2) % sides]!;
        const top = [[0, 0], [fx * radius, fy * radius], b, a].map((p) => [...p, z[1]]);
        this.face(frame, [0, 0, 1], top, tint);
      }
    }
  }

  /** Sudut berurutan sehingga sisi luarnya menghadap `normal`. */
  private face(
    { x, y, along, out }: Frame,
    [nu, nv, nz]: readonly number[],
    corners: ReadonlyArray<readonly number[]>,
    tint: number,
  ): void {
    const base = this.tint.length;
    for (const [u, v, z] of corners) {
      this.position.push(
        Math.round(x + (along[0] * u! + out[0] * v!) * CM),
        Math.round(y + (along[1] * u! + out[1] * v!) * CM),
        Math.round(z! * CM),
      );
      this.normal.push(
        Math.round((along[0] * nu! + out[0] * nv!) * INT8),
        Math.round((along[1] * nu! + out[1] * nv!) * INT8),
        Math.round(nz! * INT8),
        0,
      );
      this.tint.push(tint);
    }
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  toMesh<Layer extends string>(layer: Layer): Omit<DecodedMesh, 'layer'> & { layer: Layer } {
    return {
      layer,
      position: Int16Array.from(this.position),
      normal: Int8Array.from(this.normal),
      tint: Uint8Array.from(this.tint),
      facade: null,
      way: this.way.length > 0 ? Uint16Array.from(this.way) : null,
      index: Uint32Array.from(this.index),
    };
  }
}

export interface Sheets {
  /** Beton dan plester. */
  trim: PartSheet;
  /** Seng, besi, dan plastik. */
  metal: PartSheet;
  /** Hanya bidang bergambar. */
  sign: PartSheet;
  /** Lantai beton. */
  floor: PartSheet;
}
