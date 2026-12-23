import { InstancedMesh, Matrix4, MeshLambertMaterial, type Scene } from 'three';
import type { DecodedChunk } from '../../world/decodeChunk';
import { chunkCenter, type PropKind } from '../../world/mapFormat';
import { placementMatrix } from '../coords';
import { buildPropShape } from './propShapes';

const GROWTH = 1.5;
const MATRIX_SIZE = 16;

/** Semua properti satu jenis digambar dalam satu InstancedMesh, dari chunk mana pun asalnya. */
class PropKindField {
  private mesh: InstancedMesh | null = null;
  private readonly scene: Scene;
  private readonly kind: PropKind;
  private readonly material: MeshLambertMaterial;
  private readonly placed = new Map<string, Float32Array>();
  private dirty = false;

  constructor(scene: Scene, kind: PropKind, material: MeshLambertMaterial) {
    this.scene = scene;
    this.kind = kind;
    this.material = material;
  }

  set(key: string, matrices: Float32Array | null): void {
    if (matrices) this.placed.set(key, matrices);
    else if (!this.placed.delete(key)) return;
    this.dirty = true;
  }

  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    let floats = 0;
    for (const part of this.placed.values()) floats += part.length;
    const mesh = this.withRoom(floats / MATRIX_SIZE);
    if (!mesh) return;
    let at = 0;
    for (const part of this.placed.values()) {
      mesh.instanceMatrix.array.set(part, at);
      at += part.length;
    }
    mesh.count = floats / MATRIX_SIZE;
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }

  private withRoom(count: number): InstancedMesh | null {
    if (this.mesh && this.mesh.instanceMatrix.count >= count) return this.mesh;
    const shape = this.mesh?.geometry ?? buildPropShape(this.kind);
    if (!shape) return null;
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.dispose();
    }
    this.mesh = new InstancedMesh(shape, this.material, Math.ceil(count * GROWTH));
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    return this.mesh;
  }
}

export class PropField {
  private readonly material = new MeshLambertMaterial({ vertexColors: true });
  private readonly kinds = new Map<PropKind, PropKindField>();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  add(key: string, { cx, cy, props }: DecodedChunk): void {
    const matrix = new Matrix4();
    for (const { kind, instances } of props) {
      const matrices = new Float32Array((instances.length / 4) * MATRIX_SIZE);
      for (let i = 0; i < instances.length; i += 4) {
        const [x, y, yaw, scale] = instances.subarray(i, i + 4) as unknown as [
          number,
          number,
          number,
          number,
        ];
        placementMatrix(matrix, x + chunkCenter(cx), y + chunkCenter(cy), yaw, scale);
        matrix.toArray(matrices, i * (MATRIX_SIZE / 4));
      }
      this.fieldOf(kind).set(key, matrices);
    }
  }

  remove(key: string): void {
    for (const field of this.kinds.values()) field.set(key, null);
  }

  flush(): void {
    for (const field of this.kinds.values()) field.flush();
  }

  private fieldOf(kind: PropKind): PropKindField {
    let field = this.kinds.get(kind);
    if (!field) {
      field = new PropKindField(this.scene, kind, this.material);
      this.kinds.set(kind, field);
    }
    return field;
  }
}
