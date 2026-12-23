import { type BufferGeometry, InstancedMesh, type Material, Matrix4, type Scene } from 'three';
import type { DecodedChunk, DecodedProps } from '../../world/decodeChunk';
import { chunkCenter, type PropKind } from '../../world/mapFormat';
import { placementMatrix } from '../coords';
import { createPoolMaterial, createPoolShape, createPropMaterial, type PropUniforms } from './propMaterial';
import { buildPropShape } from './propShapes';

const GROWTH = 1.5;
const MATRIX_SIZE = 16;
const GOLDEN_RATIO = 0.618034;

interface Layer {
  geometry: BufferGeometry;
  material: Material;
}

/** Semua properti satu jenis, dari chunk mana pun asalnya. Tiap lapisan satu InstancedMesh. */
class PropKindField {
  private meshes: InstancedMesh[] = [];
  private readonly scene: Scene;
  private readonly layers: readonly Layer[];
  private readonly placed = new Map<string, Float32Array>();
  private dirty = false;

  constructor(scene: Scene, layers: readonly Layer[]) {
    this.scene = scene;
    this.layers = layers;
  }

  set(key: string, matrices: Float32Array | null): void {
    if (matrices) this.placed.set(key, matrices);
    else if (!this.placed.delete(key)) return;
    this.dirty = true;
  }

  flush(share: number, force: boolean): void {
    if (!this.dirty && !force) return;
    this.dirty = false;
    const parts = [...this.placed.values()].map((all) =>
      all.subarray(0, Math.round((all.length / MATRIX_SIZE) * share) * MATRIX_SIZE),
    );
    const count = parts.reduce((sum, part) => sum + part.length, 0) / MATRIX_SIZE;
    this.makeRoom(count);
    const matrices = this.meshes[0]?.instanceMatrix;
    if (!matrices) return;
    let at = 0;
    for (const part of parts) {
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

type IsTaken = (x: number, y: number) => boolean;

/** Diacak merata, jadi memakai sebagian dari depan tetap tersebar di seluruh chunk. */
function shuffledMatrices(
  { instances }: DecodedProps,
  centerX: number,
  centerY: number,
  isTaken: IsTaken,
): Float32Array {
  const free = Array.from({ length: instances.length / 4 }, (_, i) => i).filter(
    (i) => !isTaken(instances[i * 4]! + centerX, instances[i * 4 + 1]! + centerY),
  );
  const matrices = new Float32Array(free.length * MATRIX_SIZE);
  const matrix = new Matrix4();
  const order = free.sort((a, b) => ((a * GOLDEN_RATIO) % 1) - ((b * GOLDEN_RATIO) % 1));
  order.forEach((from, to) => {
    const [x, y, yaw, scale] = instances.subarray(from * 4, from * 4 + 4) as unknown as [
      number,
      number,
      number,
      number,
    ];
    placementMatrix(matrix, x + centerX, y + centerY, yaw, scale);
    matrix.toArray(matrices, to * MATRIX_SIZE);
  });
  return matrices;
}

export class PropField {
  readonly solid: Material;
  /** Petak yang tidak boleh ditumbuhi pohon atau tiang. Diisi sebelum chunk pertama. */
  isTaken: IsTaken = () => false;
  private readonly pool: Material;
  private readonly kinds = new Map<PropKind, PropKindField>();
  private readonly scene: Scene;
  private share = 1;

  constructor(scene: Scene, uniforms: PropUniforms) {
    this.scene = scene;
    this.solid = createPropMaterial(uniforms);
    this.pool = createPoolMaterial(uniforms);
  }

  add(key: string, { cx, cy, props }: DecodedChunk): void {
    for (const part of props)
      this.fieldOf(part.kind).set(
        key,
        shuffledMatrices(part, chunkCenter(cx), chunkCenter(cy), this.isTaken),
      );
  }

  remove(key: string): void {
    for (const field of this.kinds.values()) field.set(key, null);
  }

  /** Dipanggil tiap frame. `share` adalah bagian properti yang ditampilkan. */
  update(share: number, lampsOn: boolean): void {
    this.pool.visible = lampsOn;
    for (const field of this.kinds.values()) field.flush(share, share !== this.share);
    this.share = share;
  }

  private fieldOf(kind: PropKind): PropKindField {
    let field = this.kinds.get(kind);
    if (!field) {
      const shape = buildPropShape(kind);
      const layers: Layer[] = shape ? [{ geometry: shape, material: this.solid }] : [];
      if (kind === 'streetLamp') layers.push({ geometry: createPoolShape(), material: this.pool });
      field = new PropKindField(this.scene, layers);
      this.kinds.set(kind, field);
    }
    return field;
  }
}
