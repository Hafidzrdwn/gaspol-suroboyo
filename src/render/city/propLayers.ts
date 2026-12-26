import { type BufferGeometry, InstancedMesh, type Material, type Matrix4, type Scene, Vector3 } from 'three';
import { PLAYER_ONLY_LAYER } from '../layers';
import { type Hull, hullOf } from './knockPose';

const GROWTH = 1.5;
const MATRIX_SIZE = 16;
/** Daftar benda dekat disusun ulang setelah kamera bergeser sejauh ini. */
const RESORT_M = 4;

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

  /** Hanya kelompok di `shown` yang dikirim ke GPU. `isRegrouped` benar kalau isinya baru berubah. */
  flush(shown: ReadonlySet<string>, isRegrouped: boolean, eye = this.seenFrom, reachM = Infinity): void {
    const hasMoved = this.seenFrom.distanceTo(eye) > RESORT_M || reachM !== this.reachM;
    if (!this.dirty && !isRegrouped && !hasMoved) return;
    this.dirty = false;
    this.reachM = reachM;
    this.seenFrom.copy(eye);
    let length = 0;
    for (const [key, part] of this.placed) if (shown.has(key)) length += part.length;
    this.makeRoom(length / MATRIX_SIZE);
    const matrices = this.meshes[0]?.instanceMatrix;
    if (!matrices) return;
    let at = 0;
    for (const [key, part] of this.placed) {
      if (shown.has(key)) at = this.copyNear(part, matrices.array as Float32Array, at);
    }
    const count = at / MATRIX_SIZE;
    matrices.needsUpdate = true;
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
      for (let n = 0; n < MATRIX_SIZE; n++) out[at + n] = part[i + n]!;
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
