import { type CellName, cellUv } from './leafSheet';
import { add, sidesOf, unit, type Vec } from './vec';

export interface TreeMesh {
  position: Float32Array<ArrayBuffer>;
  normal: Float32Array<ArrayBuffer>;
  uv: Float32Array<ArrayBuffer>;
  /** Terang dan rona yang dipanggang, dikalikan ke tekstur. */
  color: Float32Array<ArrayBuffer>;
  /** Goyangan (m) dan 1 untuk daun atau 0 untuk batang. */
  traits: Float32Array<ArrayBuffer>;
  index: Uint16Array<ArrayBuffer>;
}

type Tone = readonly [r: number, g: number, b: number];

interface Card {
  center: Vec;
  /** Arah lebar dan tinggi lembar, sudah termasuk separuh ukurannya. */
  right: Vec;
  up: Vec;
  /** Arah hadap untuk cahaya, biasanya keluar dari tajuk. */
  normal: Vec;
  cell: CellName;
  tone: Tone;
}

export const gray = (shade: number): Tone => [shade, shade, shade];

/** Mengumpulkan lembar daun dan batang menjadi satu bentuk. */
export class TreeBuilder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly leafy: number[] = [];
  private readonly index: number[] = [];

  /** Satu titik. `u` dan `v` 0 sampai 1 di dalam petak `cell`. */
  vertex(at: Vec, normal: Vec, cell: CellName, u: number, v: number, tone: Tone): number {
    this.position.push(...at);
    this.normal.push(...unit(normal));
    this.uv.push(...cellUv(cell, u, v));
    this.color.push(...tone);
    this.leafy.push(cell === 'bark' ? 0 : 1);
    return this.leafy.length - 1;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.index.push(a, b, c, a, c, d);
  }

  /** Lembar daun. Arah cahaya tiap sudut sedikit menyebar supaya tampak bergumpal. */
  card({ center, right, up, normal, cell, tone }: Card): void {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    const [a, b, c, d] = corners.map(([s, t]) => {
      const reach = add(add([0, 0, 0], right, s), up, t);
      return this.vertex(
        add(center, reach),
        add(normal, unit(reach), 0.45),
        cell,
        (s + 1) / 2,
        (t + 1) / 2,
        tone,
      );
    });
    this.quad(a!, b!, c!, d!);
  }

  /** Batang mengikuti jalur titik, makin tipis sesuai jari-jarinya. */
  tube(path: ReadonlyArray<readonly [at: Vec, radius: number]>, sides: number, shade: number): void {
    const rings = path.map(([at, radius], n) => {
      const [before, after] = [path[Math.max(0, n - 1)]![0], path[Math.min(path.length - 1, n + 1)]![0]];
      const [u, v] = sidesOf(unit(add(after, before, -1)));
      return Array.from({ length: sides + 1 }, (_, i) => {
        const angle = (i / sides) * 2 * Math.PI;
        const out = add(add([0, 0, 0], u, Math.cos(angle)), v, Math.sin(angle));
        return this.vertex(add(at, out, radius), out, 'bark', i / sides, n / (path.length - 1), gray(shade));
      });
    });
    for (let n = 1; n < rings.length; n++)
      for (let i = 0; i < sides; i++)
        this.quad(rings[n - 1]![i]!, rings[n - 1]![i + 1]!, rings[n]![i + 1]!, rings[n]![i]!);
  }

  /** `swayM` goyangan pucuk. Batang bawah diam. */
  finish(swayM: number): TreeMesh {
    let top = 0;
    for (let i = 1; i < this.position.length; i += 3) top = Math.max(top, this.position[i]!);
    const traits = this.leafy.flatMap((leaf, i) => [
      swayM * Math.max(0, this.position[i * 3 + 1]! / top) ** 2,
      leaf,
    ]);
    return {
      position: new Float32Array(this.position),
      normal: new Float32Array(this.normal),
      uv: new Float32Array(this.uv),
      color: new Float32Array(this.color),
      traits: new Float32Array(traits),
      index: new Uint16Array(this.index),
    };
  }
}
