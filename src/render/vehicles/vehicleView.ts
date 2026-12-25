import { type Material, MathUtils, Mesh, MeshLambertMaterial } from 'three';
import type { ImpactSide } from '../../sim/collide';
import { clamp } from '../../sim/math';
import type { VehicleClass, VehicleSpec } from '../../sim/types';
import { placeInScene } from '../coords';
import type { VehicleMotion } from '../motion';
import { BLOB_OPACITY, createBlobShadow } from './blobShadow';
import { FallPose } from './fallPose';
import type { VehicleModel } from './vehicleModel';

interface Sway {
  pitchPerAccel: number;
  rollPerAccel: number;
  stiffness: number;
  damping: number;
}

const SWAY: Record<VehicleClass, Sway> = {
  bike: { pitchPerAccel: 0.009, rollPerAccel: 0, stiffness: 150, damping: 15 },
  car: { pitchPerAccel: 0.0062, rollPerAccel: 0.0085, stiffness: 95, damping: 11 },
};
const MAX_SWAY_RAD = 0.09;
const SPRING_STEP_S = 1 / 120;
const STEERING_WHEEL_RATIO = 6;
const BRAKE_GLOW = { off: 0.25, lamps: 1, on: 2.4 } as const;
/** Warna bodi ditulis ulang hanya kalau bedanya terlihat. */
const VISIBLE_WEAR = 0.01;
const HEAD_GLOW = { off: 0.5, lamps: 3 } as const;

function setGlow({ material }: Mesh, glow: number): void {
  if (material instanceof MeshLambertMaterial) material.emissiveIntensity = glow;
}

/** Pegas teredam untuk ayunan bodi. Hanya tampilan, tidak memengaruhi sim. */
class Spring {
  value = 0;
  private velocity = 0;

  update(target: number, { stiffness, damping }: Sway, dt: number): void {
    for (let left = dt; left > 0; left -= SPRING_STEP_S) {
      const step = Math.min(left, SPRING_STEP_S);
      this.velocity += (stiffness * (target - this.value) - damping * this.velocity) * step;
      this.value += this.velocity * step;
    }
  }
}

export class VehicleView {
  private readonly pitch = new Spring();
  private readonly roll = new Spring();
  readonly model: VehicleModel;
  private readonly spec: VehicleSpec;
  private readonly shadow: Mesh;
  private readonly restHeight: number;
  private readonly fall: FallPose | null;
  private shownBody = 1;
  private spin = 0;

  constructor(model: VehicleModel, spec: VehicleSpec) {
    this.model = model;
    this.spec = spec;
    this.shadow = createBlobShadow(spec.cls);
    this.restHeight = model.body.position.y;
    model.root.rotation.order = 'YXZ';
    for (const { node } of model.wheels) node.rotation.order = 'YXZ';
    model.root.traverse((node) => {
      if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
    });
    model.root.add(this.shadow);
    this.fall = model.rider && new FallPose(model, model.rider);
  }

  /** `body` 0 sampai 1, dari hancur sampai utuh. */
  setCondition(body: number): void {
    if (Math.abs(body - this.shownBody) < VISIBLE_WEAR && body !== 1) return;
    if (body === this.shownBody) return;
    this.shownBody = body;
    this.model.setCondition(body);
  }

  setFall(down: number, side: 1 | -1, hitSide: ImpactSide): void {
    this.fall?.set(down, side, hitSide);
  }

  setSunShadow(on: boolean): void {
    (this.shadow.material as Material).opacity = on ? BLOB_OPACITY.withSun : BLOB_OPACITY.alone;
  }

  update(motion: VehicleMotion, braking: boolean, lamps: number, dt: number): void {
    const { root, wheels, body, steering, fork, brakeLights, headlights } = this.model;
    const isBike = this.spec.cls === 'bike';
    placeInScene(root, motion.x, motion.y, motion.yaw);
    root.rotation.x = -motion.lean;
    root.rotation.z = motion.nose;
    this.fall?.apply(dt);
    this.shadow.rotation.x = -root.rotation.x;
    this.shadow.rotation.z = -root.rotation.z;
    this.spin = (this.spin + (motion.speed / this.spec.wheelRadiusM) * dt) % (2 * Math.PI);
    for (const { node, steers } of wheels) {
      node.rotation.y = steers ? motion.steerAngle : 0;
      node.rotation.z = -this.spin;
    }
    if (fork) fork.rotation.y = motion.steerAngle;
    if (isBike) steering.rotation.y = motion.steerAngle;
    else steering.rotation.x = -motion.steerAngle * STEERING_WHEEL_RATIO;
    const sway = SWAY[this.spec.cls];
    this.pitch.update(clamp(motion.forwardAccel * sway.pitchPerAccel, -MAX_SWAY_RAD, MAX_SWAY_RAD), sway, dt);
    this.roll.update(clamp(motion.lateralAccel * sway.rollPerAccel, -MAX_SWAY_RAD, MAX_SWAY_RAD), sway, dt);
    body.rotation.z = this.pitch.value;
    body.rotation.x = this.roll.value;
    body.position.y = this.restHeight - Math.abs(this.pitch.value) * 0.25;
    setGlow(brakeLights, braking ? BRAKE_GLOW.on : MathUtils.lerp(BRAKE_GLOW.off, BRAKE_GLOW.lamps, lamps));
    setGlow(headlights, MathUtils.lerp(HEAD_GLOW.off, HEAD_GLOW.lamps, lamps));
  }

  dispose(): void {
    this.model.root.removeFromParent();
    this.model.dispose();
  }
}
