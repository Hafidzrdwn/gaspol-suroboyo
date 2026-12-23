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

/** Bagian yang miring, lalu lepas, saat bodi makin rusak. */
interface Loose {
  /** Kemiringan dalam radian terhadap titik pasangnya. */
  sag: Vec3;
  sagsBelow: number;
  fallsBelow: number;
}

const WORN = new Color('#6b6459');
const SCRATCH = new Color('#b9b5ac');
/** Bagian bidang bercat yang tergores saat bodi habis. */
const MAX_SCRATCHED = 0.3;
const SCRATCH_DEPTH = 0.55;
const GOLDEN_RATIO = 0.618034;
/** Bukan nol, supaya arah cahayanya tetap terhitung. */
const GONE_SCALE = 1e-4;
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
  private readonly loose: Array<Loose & { bone: Bone }> = [];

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
    this.loose.push({ ...loose, bone });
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
    const { setPaint, setWear } = paintControls(mesh, this.shades);
    const setCondition = (condition: number) => {
      setWear(1 - condition);
      for (const { bone, sag, sagsBelow, fallsBelow } of this.loose) {
        if (condition < sagsBelow) bone.rotation.set(...sag);
        else bone.rotation.set(0, 0, 0);
        bone.scale.setScalar(condition < fallsBelow ? GONE_SCALE : 1);
      }
    };
    return { mesh, setPaint, setCondition };
  }
}

function paintControls(mesh: SkinnedMesh, shades: readonly number[]) {
  const paint = new Color('#ffffff');
  let wear = 0;
  const apply = () => {
    const colors = mesh.geometry.getAttribute('color');
    const mixed = paint.clone().lerp(WORN, wear * MAX_WEAR);
    const scratched = mixed.clone().lerp(SCRATCH, SCRATCH_DEPTH);
    shades.forEach((shade, i) => {
      if (shade === 0) return;
      const face = Math.floor(i / 3);
      const { r, g, b } = (face * GOLDEN_RATIO) % 1 < wear * MAX_SCRATCHED ? scratched : mixed;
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
