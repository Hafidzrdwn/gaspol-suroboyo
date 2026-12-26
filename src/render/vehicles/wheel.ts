import { type Bone, LatheGeometry, Vector2 } from 'three';
import { matte, metal } from './finish';
import type { RigBuilder } from './rig';
import { box, type Vec3 } from './shapes';

export interface WheelSize {
  radius: number;
  width: number;
  rimRadius: number;
  spokes: number;
}

const TIRE = matte('#1d1f22');
const RIM = metal('#c3c8cc');
const HUB = '#3a3f45';
const SEGMENTS = 18;

export function addWheel(rig: RigBuilder, bone: Bone, [x, y, z]: Vec3, size: WheelSize): void {
  const { radius, width, rimRadius, spokes } = size;
  const half = width / 2;
  const place = (geometry: LatheGeometry) => geometry.rotateX(Math.PI / 2).translate(x, y, z);
  const turned = (profile: ReadonlyArray<readonly [r: number, side: number]>) =>
    place(
      new LatheGeometry(
        profile.map(([r, side]) => new Vector2(r, side)),
        SEGMENTS,
      ),
    );
  const shoulder = Math.min(half * 0.35, 0.03);
  rig.add(
    bone,
    TIRE,
    turned([
      [rimRadius, -half],
      [radius - shoulder, -half],
      [radius, -half + shoulder],
      [radius, half - shoulder],
      [radius - shoulder, half],
      [rimRadius, half],
    ]),
  );
  rig.add(
    bone,
    HUB,
    turned([
      [0.001, -half * 0.35],
      [rimRadius, -half * 0.35],
      [rimRadius, half * 0.35],
      [0.001, half * 0.35],
    ]),
  );
  for (let i = 0; i < spokes; i++) {
    const spoke = box([rimRadius * 0.92, rimRadius * 0.2, width * 0.86], [rimRadius * 0.5, 0, 0]);
    rig.add(bone, RIM, spoke.rotateZ((i / spokes) * 2 * Math.PI).translate(x, y, z));
  }
}
