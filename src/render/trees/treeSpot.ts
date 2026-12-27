import { Color } from 'three';
import { BLOOM_FORM, type TreeKind } from '../../world/treeKinds';
import { hash } from '../textures/noise';

const BLOOMS = ['#ef9fbd', '#f3c63c', '#f6efec'] as const;

export interface TreeSpot {
  x: number;
  y: number;
  yaw: number;
  scale: number;
}

export interface Tree extends TreeSpot {
  form: number;
  tint: Color;
}

/** Rona sedikit berbeda per pohon, selalu sama untuk letak yang sama. */
export function tintOf(kind: TreeKind, form: number, { x, y }: TreeSpot): Color {
  const random = (salt: number) => hash(Math.round(x * 10), Math.round(y * 10), salt);
  const light = 0.84 + 0.3 * random(1);
  if (kind === 'tabebuya' && form === BLOOM_FORM)
    return new Color(BLOOMS[Math.floor(random(2) * BLOOMS.length)]).multiplyScalar(light);
  const warm = 0.22 * (random(3) - 0.4);
  return new Color(light * (1 + warm), light, light * (1 - warm));
}
