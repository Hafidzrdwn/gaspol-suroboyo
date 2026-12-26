import { type DirectionalLight, Matrix4, Vector3 } from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { toScene } from '../coords';
import type { GroundFocus } from '../motion';
import type { Quality } from '../quality';

interface Range {
  halfSizeM: number;
  mapSize: number;
  /** Pusat bayangan digeser ke depan karena pemain melihat ke sana. */
  aheadM: number;
  normalBiasM: number;
  /** Lebar tepi lembutnya, dalam texel. */
  softTexels: number;
}

const RANGES: Record<'vehicle' | 'city', Range> = {
  vehicle: { halfSizeM: 7, mapSize: 1024, aheadM: 0, normalBiasM: 0.015, softTexels: 3.5 },
  city: { halfSizeM: 64, mapSize: 2048, aheadM: 28, normalBiasM: 0.05, softTexels: 1.5 },
};
/** Dua lapis: yang dekat tajam, yang jauh sampai sini. Three membaginya menurut arah pandang. */
const CASCADE = { reachM: 150, mapSize: 2048, normalBiasM: 0.06, softTexels: 1.6 } as const;
const HARD_TEXELS = 0.6;
const LIGHT_DISTANCE_M = 300;
const DEPTH_M = 520;
const DEPTH_BIAS = -0.0004;
const ORIGIN = new Vector3();
const UP = new Vector3(0, 1, 0);

const snap = (value: number, step: number) => Math.round(value / step) * step;

/** Bayangan matahari yang mengikuti pemain. */
export class SunShadow {
  /** Menggantikan `sun` di Ultra. Warna dan kekuatannya disalin dari sana. */
  readonly cascades = new SunLight();
  private readonly sun: DirectionalLight;
  private range: Range | null = null;
  private readonly turn = new Matrix4();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();

  constructor(sun: DirectionalLight) {
    this.sun = sun;
    sun.shadow.bias = DEPTH_BIAS;
    const { shadow } = this.cascades;
    shadow.bias = DEPTH_BIAS;
    shadow.normalBias = CASCADE.normalBiasM;
    shadow.mapSize.setScalar(CASCADE.mapSize);
    shadow.camera.far = CASCADE.reachM;
    this.cascades.castShadow = true;
    this.cascades.visible = false;
  }

  use(kind: Quality['shadow'], isSoft: boolean): void {
    const isCascade = kind === 'cascade';
    this.cascades.visible = isCascade;
    this.sun.visible = !isCascade;
    this.cascades.shadow.radius = isSoft ? CASCADE.softTexels : HARD_TEXELS;
    this.range = kind === 'none' || isCascade ? null : RANGES[kind];
    this.sun.castShadow = this.range !== null;
    if (!isCascade) release(this.cascades.shadow);
    release(this.sun.shadow);
    if (this.range) this.aim(this.range, isSoft);
  }

  /** Pusat bayangan dikunci ke kelipatan texel, supaya tepinya tidak bergetar saat pemain bergerak. */
  follow({ x, y, yaw }: GroundFocus, toLight: Vector3): void {
    const { sun, cascades, focus, right, up } = this;
    if (cascades.visible) {
      cascades.color.copy(sun.color);
      cascades.intensity = sun.intensity;
      cascades.position.copy(toLight);
      return;
    }
    const { halfSizeM, mapSize, aheadM } = this.range ?? RANGES.vehicle;
    toScene(focus, x + Math.cos(yaw) * aheadM, y + Math.sin(yaw) * aheadM, 0);
    this.turn.lookAt(toLight, ORIGIN, UP);
    right.setFromMatrixColumn(this.turn, 0);
    up.setFromMatrixColumn(this.turn, 1);
    const texel = (2 * halfSizeM) / mapSize;
    const across = focus.dot(right);
    const along = focus.dot(up);
    focus.addScaledVector(right, snap(across, texel) - across);
    focus.addScaledVector(up, snap(along, texel) - along);
    sun.target.position.copy(focus);
    sun.target.updateMatrixWorld();
    sun.position.copy(focus).addScaledVector(toLight, LIGHT_DISTANCE_M);
  }

  private aim({ halfSizeM, mapSize, normalBiasM, softTexels }: Range, isSoft: boolean): void {
    const { shadow } = this.sun;
    shadow.camera.left = shadow.camera.bottom = -halfSizeM;
    shadow.camera.right = shadow.camera.top = halfSizeM;
    shadow.camera.near = 1;
    shadow.camera.far = DEPTH_M;
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = normalBiasM;
    shadow.radius = isSoft ? softTexels : HARD_TEXELS;
    shadow.mapSize.setScalar(mapSize);
  }
}

/** Peta bayangan lama dilepas dari memori GPU, dan dibuat lagi kalau dipakai. */
function release(shadow: DirectionalLight['shadow'] | SunLight['shadow']): void {
  shadow.map?.dispose();
  shadow.map = null;
}
