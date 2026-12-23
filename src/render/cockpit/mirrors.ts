import {
  type Bone,
  type BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../vehicles/shapes';

const SKY = new Color('#8fa9bd');
const HORIZON = new Color('#ffcf9c');
const GROUND = new Color('#575c63');

/** Pantulan tetap: langit di atas, jalan di bawah. `shape` digambar di bidang XY menghadap +Z. */
export function mirrorGlass(
  shape: BufferGeometry,
  at: Vec3,
  turnRad: number,
  tiltRad: number,
): BufferGeometry {
  shape.computeBoundingBox();
  const halfHeight = shape.boundingBox!.max.y;
  const position = shape.getAttribute('position');
  const mixed = new Color();
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const up = position.getY(i) / halfHeight;
    mixed.copy(HORIZON).lerp(up > 0 ? SKY : GROUND, Math.min(1, Math.abs(up) * 1.4));
    colors.push(mixed.r, mixed.g, mixed.b);
  }
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return shape
    .rotateY(-Math.PI / 2 + turnRad)
    .rotateZ(-tiltRad)
    .translate(...at);
}

export function attachMirrors(bone: Bone, glasses: BufferGeometry[]): void {
  const mesh = new Mesh(mergeGeometries(glasses), new MeshBasicMaterial({ vertexColors: true }));
  mesh.position.sub(bone.getWorldPosition(new Vector3()));
  bone.add(mesh);
}
