import { type BufferGeometry, type Material, MathUtils, Mesh, MeshLambertMaterial } from 'three';
import { WATER_LEVEL_M } from '../../sim/basin';
import type { FlightSpot } from '../../sim/flungRider';
import { clamp } from '../../sim/math';
import type { VehicleClass, VehicleSpec } from '../../sim/types';
import { placeInScene } from '../coords';
import type { VehicleMotion } from '../motion';
import type { Daylight } from '../sky/daylight';
import { BLOB_OPACITY, createBlobShadow } from './blobShadow';
import { type Fall, FallPose } from './fallPose';
import { LampHalo } from './lampHalo';
import type { VehicleModel } from './vehicleModel';

interface Sway {
  pitchPerAccel: number;
  rollPerAccel: number;
  stiffness: number;
  damping: number;
}

const SWAY: Record<VehicleClass, Sway> = {
  bike: { pitchPerAccel: 0.012, rollPerAccel: 0, stiffness: 130, damping: 11 },
  car: { pitchPerAccel: 0.0055, rollPerAccel: 0.006, stiffness: 85, damping: 8 },
};
/** Lebih dari ini bumper mobil menyentuh aspal. */
const MAX_SWAY_RAD: Record<VehicleClass, number> = { bike: 0.08, car: 0.04 };
const SPRING_STEP_S = 1 / 120;
const STEERING_WHEEL_RATIO = 6;
const BRAKE_GLOW = { off: 0.25, lamps: 1, on: 2.4 } as const;
/** Warna bodi ditulis ulang hanya kalau bedanya terlihat. */
const VISIBLE_WEAR = 0.01;
/** Bayangan gelap di bawah kendaraan hilang begitu rodanya lepas dari jalan. */
const SHADOW_FROM_M = -0.08;
const HEAD_GLOW = { off: 0.5, lamps: 3 } as const;
/** Lampu meredup sejak rodanya sedalam ini di air, lalu mati saat seluruh bodinya tenggelam. */
const DROWNING_M = { from: 0.3, to: 1.7 } as const;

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
  private readonly halo: LampHalo;
  private readonly restHeight: number;
  private readonly fall: FallPose | null;
  private readonly solids: Array<Mesh<BufferGeometry, Material>> = [];
  private hasSunShadow = false;
  private isSeen = true;
  /** Terang lampu depan: 0 di siang hari atau setelah terendam. */
  lampPower = 0;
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
      if (!(node instanceof Mesh)) return;
      node.castShadow = node.receiveShadow = true;
      this.solids.push(node);
    });
    this.halo = new LampHalo(model);
    model.body.add(this.halo.mesh);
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

  startFall(fall: Fall): void {
    this.fall?.start(fall);
  }

  setFall(down: number, flung: FlightSpot | null): void {
    this.fall?.set(down, flung);
  }

  setSunShadow(on: boolean): void {
    this.hasSunShadow = on;
    this.setSeen(this.isSeen);
  }

  /** Dari kokpit, kendaraan sendiri tidak digambar tapi bayangannya tetap jatuh di aspal. */
  setSeen(on: boolean): void {
    this.isSeen = on;
    this.model.root.visible = on || this.hasSunShadow;
    this.shadow.visible = on;
    for (const { material } of this.solids) material.colorWrite = material.depthWrite = on;
  }

  update(
    motion: VehicleMotion,
    braking: boolean,
    { lamps, effects }: Pick<Daylight, 'lamps' | 'effects'>,
    dt: number,
  ): void {
    const { root, wheels, body, steering, fork, brakeLights, headlights } = this.model;
    const isBike = this.spec.cls === 'bike';
    placeInScene(root, motion.x, motion.y, motion.yaw);
    root.position.y = motion.drop;
    this.shadow.visible = this.isSeen && motion.drop > SHADOW_FROM_M;
    // Lampu jalan tidak membuat bayangan sendiri, jadi di malam hari bayangan bawaan ini yang menggantikannya.
    (this.shadow.material as Material).opacity = MathUtils.lerp(
      this.hasSunShadow ? BLOB_OPACITY.withSun : BLOB_OPACITY.alone,
      BLOB_OPACITY.alone,
      lamps,
    );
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
    const most = MAX_SWAY_RAD[this.spec.cls];
    this.pitch.update(clamp(motion.forwardAccel * sway.pitchPerAccel, -most, most), sway, dt);
    this.roll.update(clamp(motion.lateralAccel * sway.rollPerAccel, -most, most), sway, dt);
    body.rotation.z = this.pitch.value;
    body.rotation.x = this.roll.value;
    body.position.y = this.restHeight + motion.dip;
    const wetM = WATER_LEVEL_M - motion.drop;
    const alive = 1 - MathUtils.smoothstep(wetM, DROWNING_M.from, DROWNING_M.to);
    const power = lamps * alive;
    this.lampPower = power;
    const rear = braking ? BRAKE_GLOW.on : MathUtils.lerp(BRAKE_GLOW.off, BRAKE_GLOW.lamps, power);
    setGlow(brakeLights, rear * alive);
    const hasHalo = this.isSeen && effects.halos;
    this.halo.set(hasHalo ? power : 0, hasHalo && braking && alive > 0.5);
    setGlow(headlights, MathUtils.lerp(HEAD_GLOW.off * alive, HEAD_GLOW.lamps, power));
  }

  dispose(): void {
    this.model.root.removeFromParent();
    this.model.dispose();
  }
}
