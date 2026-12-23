import {
  Bone,
  type BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from './shapes';

/** Warna tetap, atau cat yang bisa diganti pemain dengan pengali terang. */
export type Finish = string | { paint: number };

/** Bagian yang ikut dua tulang, misalnya lengan dari bahu ke setang. */
export interface Blend {
  bone: Bone;
  weight: (p: Vector3) => number;
}

const WORN = new Color('#6b6459');
const MAX_WEAR = 0.45;

function plain(source: BufferGeometry): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source.clone();
  for (const name of Object.keys(geometry.attributes)) {
    if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
  }
  return geometry;
}

/** Merakit banyak bentuk menjadi satu mesh bertulang, jadi seluruh kendaraan cukup satu draw call. */
export class RigBuilder {
  readonly root = new Group();
  private readonly bones: Bone[] = [];
  private readonly parts: BufferGeometry[] = [];
  private readonly shades: number[] = [];

  addBone(at: Vec3, parent: Object3D = this.root): Bone {
    const bone = new Bone();
    bone.position.set(...at).sub(parent.getWorldPosition(new Vector3()));
    parent.add(bone);
    bone.updateWorldMatrix(true, false);
    this.bones.push(bone);
    return bone;
  }

  /** Bentuk ditulis dalam koordinat kendaraan, bukan koordinat tulang. */
  add(bone: Bone, finish: Finish, shape: BufferGeometry, blend?: Blend): this {
    const geometry = plain(shape);
    const position = geometry.getAttribute('position');
    const color = new Color(typeof finish === 'string' ? finish : '#ffffff');
    const shade = typeof finish === 'string' ? 0 : finish.paint;
    const colors: number[] = [];
    const indices: number[] = [];
    const weights: number[] = [];
    const p = new Vector3();
    const main = this.bones.indexOf(bone);
    const other = blend ? this.bones.indexOf(blend.bone) : 0;
    for (let i = 0; i < position.count; i++) {
      const share = blend ? blend.weight(p.fromBufferAttribute(position, i)) : 0;
      colors.push(color.r, color.g, color.b);
      indices.push(main, other, 0, 0);
      weights.push(1 - share, share, 0, 0);
      this.shades.push(shade);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
    this.parts.push(geometry);
    return this;
  }

  build() {
    const material = new MeshLambertMaterial({ vertexColors: true });
    const mesh = new SkinnedMesh(mergeGeometries(this.parts), material);
    this.root.updateMatrixWorld(true);
    this.root.add(mesh);
    mesh.bind(new Skeleton(this.bones));
    mesh.frustumCulled = false;
    return { mesh, ...paintControls(mesh, this.shades) };
  }
}

function paintControls(mesh: SkinnedMesh, shades: readonly number[]) {
  const paint = new Color('#ffffff');
  let wear = 0;
  const apply = () => {
    const colors = mesh.geometry.getAttribute('color');
    const mixed = paint.clone().lerp(WORN, wear * MAX_WEAR);
    shades.forEach((shade, i) => {
      if (shade > 0) colors.setXYZ(i, mixed.r * shade, mixed.g * shade, mixed.b * shade);
    });
    colors.needsUpdate = true;
  };
  return {
    setPaint(hex: string) {
      paint.set(hex);
      apply();
    },
    setCondition(body: number) {
      wear = 1 - body;
      apply();
    },
  };
}

/** Mesh kecil yang menempel di tulang, untuk lampu dan kaca. */
export function attach(bone: Bone, shapes: readonly BufferGeometry[], material: Material): Mesh {
  const mesh = new Mesh(mergeGeometries(shapes.map(plain)), material);
  const offset = bone.getWorldPosition(new Vector3());
  mesh.geometry.translate(-offset.x, -offset.y, -offset.z);
  bone.add(mesh);
  return mesh;
}

export const lampMaterial = (color: string, glow: number) =>
  new MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });

export function disposeTree(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
    (node.material as Material).dispose();
  });
}
