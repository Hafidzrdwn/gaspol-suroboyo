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

const FIRST_ROOM = 32;

/** Pohon dekat dengan bentuk dan tingkat detail yang sama. Isinya disusun ulang saat pemain bergerak. */
export class TreeCrowd {
  private readonly scene: Scene;
  private mesh: InstancedMesh;
  private count = 0;

  constructor(scene: Scene, geometry: BufferGeometry, material: Material) {
    this.scene = scene;
    this.mesh = this.build(geometry, material, FIRST_ROOM);
    scene.add(this.mesh);
  }

  set castShadow(on: boolean) {
    this.mesh.castShadow = on;
  }

  clear(): void {
    this.count = 0;
  }

  push(matrix: Matrix4, tint: Color): void {
    if (this.count === this.mesh.instanceMatrix.count) this.grow();
    this.mesh.setMatrixAt(this.count, matrix);
    this.mesh.setColorAt(this.count, tint);
    this.count++;
  }

  /** Dipanggil setelah semua pohon dimasukkan. */
  finish(): void {
    const { mesh, count } = this;
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) return;
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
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
