import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Vec3 } from '../vehicles/shapes';
import { warp } from '../vehicles/shapes';

const CAPACITY = 64;
const GRAVITY = 9.81;
const BOUNCE = 0.32;
const GROUND_GRIP = 0.55;
/** Pantulan lebih pelan dari ini berarti berhenti. */
const REST_MS = 0.7;
const LIFE_S = 9;
const SHRINK_S = 0.8;
const MAX_SPIN_RAD_S = 14;
/** Lebih tinggi dari ini, tanah di bawahnya tidak perlu dicari. */
const NEAR_GROUND_M = 0.4;

interface Chip {
  /** Detik tersisa, 0 berarti kosong. */
  left: number;
  isResting: boolean;
  spin: number;
  at: Vector3;
  velocity: Vector3;
  axis: Vector3;
  size: Vector3;
  turn: Quaternion;
}

const newChip = (): Chip => ({
  left: 0,
  isResting: false,
  spin: 0,
  at: new Vector3(),
  velocity: new Vector3(),
  axis: new Vector3(),
  size: new Vector3(),
  turn: new Quaternion(),
});

const matrix = new Matrix4();
const seen = new Vector3();
const step = new Quaternion();

/** Kubus bersudut tidak rata, supaya semua kepingan bisa memakai satu bentuk. */
const shardShape = () =>
  warp(new BoxGeometry(1, 1, 1), (p) => {
    p.x *= 1 - 0.3 * Math.abs(p.y + p.z);
    p.z *= 1 + 0.35 * p.x;
  });

/** Kolam pecahan berukuran tetap. Yang tertua dipakai ulang saat penuh. */
export class Debris {
  readonly mesh = new InstancedMesh(shardShape(), new MeshLambertMaterial(), CAPACITY);
  private readonly chips = Array.from({ length: CAPACITY }, newChip);
  private next = 0;

  constructor() {
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.setColorAt(0, new Color());
  }

  set limit(limit: number) {
    this.mesh.count = Math.min(CAPACITY, limit);
  }

  emit(color: Color, [x, y, z]: Vec3, at: Vector3, velocity: Vector3): void {
    const { count } = this.mesh;
    if (count === 0) return;
    const i = this.next % count;
    this.next = i + 1;
    const chip = this.chips[i]!;
    chip.left = LIFE_S * (0.7 + 0.3 * Math.random());
    chip.isResting = false;
    chip.at.copy(at);
    chip.velocity.copy(velocity);
    chip.size.set(x, y, z);
    chip.axis.randomDirection();
    chip.turn.setFromAxisAngle(chip.axis, Math.random() * Math.PI);
    chip.spin = (Math.random() - 0.5) * 2 * MAX_SPIN_RAD_S;
    this.mesh.setColorAt(i, color);
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** `groundAt` memakai sumbu sim: x timur, y utara. */
  update(groundAt: (x: number, y: number) => number, dt: number): void {
    let isShown = false;
    for (let i = 0; i < this.mesh.count; i++) {
      const chip = this.chips[i]!;
      chip.left = Math.max(0, chip.left - dt);
      isShown ||= chip.left > 0;
      if (chip.left > 0 && !chip.isResting) move(chip, groundAt, dt);
      seen.copy(chip.size).multiplyScalar(Math.min(1, chip.left / SHRINK_S));
      this.mesh.setMatrixAt(i, matrix.compose(chip.at, chip.turn, seen));
    }
    this.mesh.instanceMatrix.needsUpdate = isShown;
    this.mesh.visible = isShown;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
    this.mesh.dispose();
  }
}

/** Jarak dari titik tengah kepingan yang miring ke sudut terbawahnya. */
function reachDown({ x, y, z, w }: Quaternion, size: Vector3): number {
  const [across, up, along] = [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)];
  return (Math.abs(across) * size.x + Math.abs(up) * size.y + Math.abs(along) * size.z) / 2;
}

function move(chip: Chip, groundAt: (x: number, y: number) => number, dt: number): void {
  const { at, velocity, size, axis, turn } = chip;
  velocity.y -= GRAVITY * dt;
  at.addScaledVector(velocity, dt);
  turn.premultiply(step.setFromAxisAngle(axis, chip.spin * dt));
  if (at.y > NEAR_GROUND_M || velocity.y > 0) return;
  const floor = groundAt(at.x, -at.z);
  if (at.y > floor + reachDown(turn, size)) return;
  at.y = floor + reachDown(turn, size);
  velocity.set(velocity.x * GROUND_GRIP, -velocity.y * BOUNCE, velocity.z * GROUND_GRIP);
  chip.spin *= GROUND_GRIP;
  if (velocity.y > REST_MS) return;
  chip.isResting = true;
  // Berhenti di sisi lebarnya, tapi arah hadapnya tetap acak.
  turn.setFromAxisAngle(axis.set(0, 1, 0), chip.spin * 10);
  at.y = floor + size.y / 2;
}
