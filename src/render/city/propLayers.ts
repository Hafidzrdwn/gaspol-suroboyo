import { type BufferGeometry, InstancedMesh, type Material, type Matrix4, type Scene } from 'three';

const GROWTH = 1.5;
const MATRIX_SIZE = 16;

export interface Layer {
  geometry: BufferGeometry;
  material: Material;
}

/** Semua benda satu jenis, dari chunk mana pun asalnya. Tiap lapisan satu InstancedMesh. */
export class PropLayers {
  private meshes: InstancedMesh[] = [];
  private readonly scene: Scene;
  private readonly layers: readonly Layer[];
  private readonly placed = new Map<string, Float32Array>();
  private dirty = false;

  constructor(scene: Scene, layers: readonly Layer[]) {
    this.scene = scene;
    this.layers = layers;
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
  flush(shown: ReadonlySet<string>, isRegrouped: boolean): void {
    if (!this.dirty && !isRegrouped) return;
    this.dirty = false;
    let length = 0;
    for (const [key, part] of this.placed) if (shown.has(key)) length += part.length;
    const count = length / MATRIX_SIZE;
    this.makeRoom(count);
    const matrices = this.meshes[0]?.instanceMatrix;
    if (!matrices) return;
    let at = 0;
    for (const [key, part] of this.placed) {
      if (!shown.has(key)) continue;
      matrices.array.set(part, at);
      at += part.length;
    }
    matrices.needsUpdate = true;
    for (const mesh of this.meshes) {
      mesh.count = count;
      mesh.visible = count > 0;
    }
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
      return mesh;
    });
    for (const mesh of this.meshes) mesh.instanceMatrix = this.meshes[0]!.instanceMatrix;
    this.scene.add(...this.meshes);
  }
}
