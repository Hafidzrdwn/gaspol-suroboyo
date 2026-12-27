import { type BufferGeometry, InstancedMesh, type Material, type Matrix4, type Scene, Vector3 } from 'three';
import { ChangedRange, copyChanged } from '../changedCopy';
import { PLAYER_ONLY_LAYER } from '../layers';
import { type Hull, hullOf } from './knockPose';

const GROWTH = 1.5;
const MATRIX_SIZE = 16;
/** Daftar benda dekat disusun ulang setelah kamera bergeser sejauh ini. */
const RESORT_M = 4;
/** Sejauh ini berarti kamera melompat ke tempat lain, jadi tidak ada yang boleh menunggu giliran. */
const JUMP_M = 12;

export interface Layer {
  geometry: BufferGeometry;
  material: Material;
}

/** Semua benda satu jenis, dari chunk mana pun asalnya. Tiap lapisan satu InstancedMesh. */
export class PropLayers {
  private meshes: InstancedMesh[] = [];
  private readonly scene: Scene;
  private readonly isSmall: boolean;
  private readonly layers: readonly Layer[];
  private readonly placed = new Map<string, Float32Array>();
  private dirty = false;
  private shape: Hull | null = null;
  private bodyM = Infinity;
  private glowM = Infinity;
  private readonly seenFrom = new Vector3();
  private readonly changed = new ChangedRange();

  /** `isSmall` untuk benda yang tidak perlu tampak di spion. */
  constructor(scene: Scene, layers: readonly Layer[], isSmall = false) {
    this.isSmall = isSmall;
    this.scene = scene;
    this.layers = layers;
  }

  /** Bentuk lapisan pertama, yaitu bendanya sendiri, untuk mencari titik terbawahnya saat miring. */
  get hull(): Hull {
    this.shape ??= hullOf(this.layers[0]!.geometry);
    return this.shape;
  }

  set(key: string, matrices: readonly Matrix4[]): void {
    const packed = new Float32Array(matrices.length * MATRIX_SIZE);
    for (const [i, matrix] of matrices.entries()) matrix.toArray(packed, i * MATRIX_SIZE);
    this.placed.set(key, packed);
    this.dirty = true;
  }

  delete(key: string): void {
    if (this.placed.delete(key)) this.dirty = true;
  }

  /** Mengubah letak satu benda, misalnya saat roboh. */
  move(key: string, index: number, matrix: Matrix4): void {
    const matrices = this.placed.get(key);
    if (!matrices) return;
    matrix.toArray(matrices, index * MATRIX_SIZE);
    this.dirty = true;
  }

  /** Benar kalau kamera sudah bergeser cukup jauh sejak daftar ini disusun. */
  isLate(eye: Vector3): boolean {
    return this.seenFrom.distanceTo(eye) > RESORT_M;
  }

  /**
   * `gaps` jarak mata ke tiap kelompok. Bendanya digambar sampai `bodyM`, dan lapisan pendarnya sampai
   * `glowM`. `mayWait` menunda susunan ulang yang hanya karena kamera bergeser.
   */
  flush(
    gaps: ReadonlyMap<string, number>,
    eye: Vector3,
    bodyM: number,
    glowM = bodyM,
    mayWait = false,
  ): void {
    const isMoved = this.isLate(eye) && !(mayWait && this.seenFrom.distanceTo(eye) < JUMP_M);
    if (!this.dirty && !isMoved && bodyM === this.bodyM && glowM === this.glowM) return;
    this.dirty = false;
    this.bodyM = bodyM;
    this.glowM = glowM;
    this.seenFrom.copy(eye);
    let length = 0;
    for (const [key, part] of this.placed) if (gaps.get(key)! <= glowM) length += part.length;
    this.makeRoom(length / MATRIX_SIZE);
    const matrices = this.meshes[0]?.instanceMatrix;
    if (!matrices) return;
    const out = matrices.array as Float32Array;
    const bodies = this.copyRing(gaps, out, 0, -1, bodyM);
    const all = glowM > bodyM ? this.copyRing(gaps, out, bodies, bodyM, glowM) : bodies;
    this.changed.send(matrices);
    for (const [layer, mesh] of this.meshes.entries()) {
      mesh.count = (layer === 0 ? bodies : all) / MATRIX_SIZE;
      mesh.visible = mesh.count > 0;
    }
  }

  private copyRing(
    gaps: ReadonlyMap<string, number>,
    out: Float32Array,
    start: number,
    fromM: number,
    toM: number,
  ): number {
    let at = start;
    for (const [key, part] of this.placed)
      if (gaps.get(key)! <= toM) at = this.copyPart(part, out, at, fromM, toM);
    return at;
  }

  /** Menyalin benda yang jaraknya dari `seenFrom` di antara keduanya. Mengembalikan letak isian berikutnya. */
  private copyPart(part: Float32Array, out: Float32Array, start: number, fromM: number, toM: number): number {
    const { seenFrom } = this;
    let at = start;
    for (let i = 0; i < part.length; i += MATRIX_SIZE) {
      const [dx, dz] = [part[i + 12]! - seenFrom.x, part[i + 14]! - seenFrom.z];
      const awayM = Math.sqrt(dx * dx + dz * dz);
      if (awayM <= fromM || awayM > toM) continue;
      if (copyChanged(out, at, part, i, MATRIX_SIZE)) this.changed.mark(at, MATRIX_SIZE);
      at += MATRIX_SIZE;
    }
    return at;
  }

  private makeRoom(count: number): void {
    if (count <= (this.meshes[0]?.instanceMatrix.count ?? 0)) return;
    for (const mesh of this.meshes) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.meshes = this.layers.map(({ geometry, material }) => {
      const mesh = new InstancedMesh(geometry, material, Math.ceil(count * GROWTH));
      mesh.frustumCulled = false;
      if (this.isSmall) mesh.layers.set(PLAYER_ONLY_LAYER);
      return mesh;
    });
    for (const mesh of this.meshes) mesh.instanceMatrix = this.meshes[0]!.instanceMatrix;
    this.scene.add(...this.meshes);
  }
}
