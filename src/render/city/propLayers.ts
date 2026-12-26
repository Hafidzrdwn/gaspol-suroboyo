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
  private reachM = Infinity;
  private readonly seenFrom = new Vector3();
  private readonly changed = new ChangedRange();

  /** `isSmall` untuk benda yang tidak perlu tampak di spion. */
  constructor(scene: Scene, layers: readonly Layer[], isSmall = false) {
    this.isSmall = isSmall;
    this.scene = scene;
    this.layers = layers;
  }

  /** Bentuk lapisan pertama, untuk mencari titik terbawahnya saat miring. */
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
   * `gaps` jarak mata ke tiap kelompok. Yang lebih jauh dari `reachM` tidak dikirim ke GPU.
   * `mayWait` menunda susunan ulang yang hanya karena kamera bergeser.
   */
  flush(gaps: ReadonlyMap<string, number>, eye: Vector3, reachM: number, mayWait = false): void {
    const isMoved = this.isLate(eye) && !(mayWait && this.seenFrom.distanceTo(eye) < JUMP_M);
    if (!this.dirty && !isMoved && reachM === this.reachM) return;
    this.dirty = false;
    this.reachM = reachM;
    this.seenFrom.copy(eye);
    let length = 0;
    for (const [key, part] of this.placed) if (gaps.get(key)! <= reachM) length += part.length;
    this.makeRoom(length / MATRIX_SIZE);
    const matrices = this.meshes[0]?.instanceMatrix;
    if (!matrices) return;
    let at = 0;
    for (const [key, part] of this.placed)
      if (gaps.get(key)! <= reachM) at = this.copyNear(part, matrices.array as Float32Array, at);
    this.changed.send(matrices);
    const count = at / MATRIX_SIZE;
    for (const mesh of this.meshes) {
      mesh.count = count;
      mesh.visible = count > 0;
    }
  }

  /** Menyalin benda yang masih terlihat jelas dari `seenFrom`. Mengembalikan letak isian berikutnya. */
  private copyNear(part: Float32Array, out: Float32Array, start: number): number {
    const { seenFrom, reachM } = this;
    let at = start;
    for (let i = 0; i < part.length; i += MATRIX_SIZE) {
      const [dx, dz] = [part[i + 12]! - seenFrom.x, part[i + 14]! - seenFrom.z];
      if (dx * dx + dz * dz > reachM * reachM) continue;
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
