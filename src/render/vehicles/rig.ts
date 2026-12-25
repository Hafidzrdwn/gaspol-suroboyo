import {
  Bone,
  BufferAttribute,
  type BufferGeometry,
  Color,
  Group,
  type Material,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Dents } from './dents';
import { type Loose, LooseParts } from './looseParts';
import type { Vec3 } from './shapes';

/** Warna tetap, atau cat yang bisa diganti pemain dengan pengali terang. */
export type Finish = string | { paint: number };

/** Bagian yang ikut dua tulang, misalnya lengan dari bahu ke setang. */
export interface Blend {
  bone: Bone;
  weight: (p: Vector3) => number;
}

const WORN = new Color('#6b6459');
const SCRATCH = new Color('#b9b5ac');
/** Bagian bidang bercat yang tergores saat bodi habis. */
const MAX_SCRATCHED = 0.07;
/** Di sekitar penyok, goresannya jauh lebih rapat. */
const SCUFFED_SHARE = 0.16;
const SCRATCH_DEPTH = 0.55;
const GOLDEN_RATIO = 0.618034;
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
  private readonly loose = new LooseParts();
  /** Tulang yang bentuknya ikut penyok. */
  private readonly soft = new Set<number>();

  addBone(at: Vec3, parent: Object3D = this.root): Bone {
    const bone = new Bone();
    bone.position.set(...at).sub(parent.getWorldPosition(new Vector3()));
    parent.add(bone);
    bone.updateWorldMatrix(true, false);
    this.bones.push(bone);
    return bone;
  }

  /** Tulang untuk bagian yang bisa lepas. `at` adalah titik pasangnya. */
  addLoose(at: Vec3, parent: Bone, loose: Loose): Bone {
    const bone = this.addBone(at, parent);
    this.loose.add(bone, at, loose);
    if (this.soft.has(this.bones.indexOf(parent))) this.soften(bone);
    return bone;
  }

  /** Bentuk di tulang ini, dan bagian lepas yang ditambahkan setelahnya, ikut penyok. */
  soften(bone: Bone): void {
    this.soft.add(this.bones.indexOf(bone));
  }

  /** Bentuk ditulis dalam koordinat kendaraan, bukan koordinat tulang. */
  add(bone: Bone, finish: Finish, shape: BufferGeometry, blend?: Blend): this {
    const geometry = plain(shape);
    const position = geometry.getAttribute('position');
    const color = new Color(typeof finish === 'string' ? finish : '#ffffff');
    const shade = typeof finish === 'string' ? 0 : finish.paint;
    const { count } = position;
    const colors = new Float32Array(count * 3);
    const indices = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    const p = new Vector3();
    const main = this.bones.indexOf(bone);
    const other = blend ? this.bones.indexOf(blend.bone) : 0;
    for (let i = 0; i < count; i++) {
      const share = blend ? blend.weight(p.fromBufferAttribute(position, i)) : 0;
      color.toArray(colors, i * 3);
      indices[i * 4] = main;
      indices[i * 4 + 1] = other;
      weights[i * 4] = 1 - share;
      weights[i * 4 + 1] = share;
      this.shades.push(shade);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(weights, 4));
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
    const dents = new Dents();
    const { setPaint, setWear } = paintControls(mesh, this.shades, dents);
    if (this.soft.size > 0) {
      const bones = mesh.geometry.getAttribute('skinIndex');
      dents.add(mesh.geometry, undefined, (i) => this.soft.has(bones.getX(i)));
    }
    const setCondition = (condition: number) => {
      if (condition === 1) dents.reset();
      setWear(1 - condition);
      this.loose.setCondition(condition);
    };
    return { mesh, setPaint, setCondition, dents, loose: this.loose };
  }
}

function paintControls(mesh: SkinnedMesh, shades: readonly number[], dents: Dents) {
  const paint = new Color('#ffffff');
  let wear = 0;
  const apply = () => {
    const colors = mesh.geometry.getAttribute('color');
    const mixed = paint.clone().lerp(WORN, wear * MAX_WEAR);
    const scratched = mixed.clone().lerp(SCRATCH, SCRATCH_DEPTH);
    shades.forEach((shade, i) => {
      if (shade === 0) return;
      const face = Math.floor(i / 3);
      const scratchedShare = dents.isScuffed(face) ? SCUFFED_SHARE : wear * MAX_SCRATCHED;
      const { r, g, b } = (face * GOLDEN_RATIO) % 1 < scratchedShare ? scratched : mixed;
      colors.setXYZ(i, r * shade, g * shade, b * shade);
    });
    colors.needsUpdate = true;
  };
  return {
    setPaint(hex: string) {
      paint.set(hex);
      apply();
    },
    setWear(amount: number) {
      wear = amount;
      apply();
    },
  };
}

/** Mesh kecil yang menempel di tulang, untuk lampu dan kaca. Ikut penyok kalau `dents` diisi. */
export function attach(
  bone: Bone,
  shapes: readonly BufferGeometry[],
  material: Material,
  dents?: Dents,
): Mesh {
  const mesh = new Mesh(mergeGeometries(shapes.map(plain)), material);
  const offset = bone.getWorldPosition(new Vector3());
  mesh.geometry.translate(-offset.x, -offset.y, -offset.z);
  dents?.add(mesh.geometry, offset);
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
