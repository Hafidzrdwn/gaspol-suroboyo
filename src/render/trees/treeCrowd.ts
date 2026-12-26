import {
  type BufferGeometry,
  type Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  type Matrix4,
  type Scene,
} from 'three';
import { ChangedRange, copyChanged } from '../changedCopy';

const FIRST_ROOM = 32;
const MATRIX_SIZE = 16;
const TINT_SIZE = 3;

/** Pohon dekat dengan bentuk dan tingkat detail yang sama. Isinya disusun ulang saat pemain bergerak. */
export class TreeCrowd {
  private readonly scene: Scene;
  private mesh: InstancedMesh;
  private count = 0;
  private readonly moved = new ChangedRange();
  private readonly tinted = new ChangedRange();

  constructor(scene: Scene, geometry: BufferGeometry, material: Material) {
    this.scene = scene;
    this.mesh = this.build(geometry, material, FIRST_ROOM);
    scene.add(this.mesh);
  }

  set castShadow(on: boolean) {
    this.mesh.castShadow = on;
  }

  set isShown(on: boolean) {
    this.mesh.visible = on && this.count > 0;
  }

  clear(): void {
    this.count = 0;
  }

  push(matrix: Matrix4, tint: Color): void {
    if (this.count === this.mesh.instanceMatrix.count) this.grow();
    const { instanceMatrix, instanceColor } = this.mesh;
    const [at, tintAt] = [this.count * MATRIX_SIZE, this.count * TINT_SIZE];
    if (copyChanged(instanceMatrix.array as Float32Array, at, matrix.elements, 0, MATRIX_SIZE))
      this.moved.mark(at, MATRIX_SIZE);
    if (copyChanged(instanceColor!.array as Float32Array, tintAt, [tint.r, tint.g, tint.b], 0, TINT_SIZE))
      this.tinted.mark(tintAt, TINT_SIZE);
    this.count++;
  }

  /** Dipanggil setelah semua pohon dimasukkan. */
  finish(): void {
    const { mesh, count } = this;
    mesh.count = count;
    this.isShown = true;
    this.moved.send(mesh.instanceMatrix);
    this.tinted.send(mesh.instanceColor!);
  }

  private build(geometry: BufferGeometry, material: Material, room: number): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, room);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(room * 3), 3);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }

  private grow(): void {
    const old = this.mesh;
    this.mesh = this.build(old.geometry, old.material as Material, old.instanceMatrix.count * 2);
    this.mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    this.mesh.instanceColor!.array.set(old.instanceColor!.array);
    this.mesh.castShadow = old.castShadow;
    this.scene.remove(old);
    old.dispose();
    this.scene.add(this.mesh);
  }
}
