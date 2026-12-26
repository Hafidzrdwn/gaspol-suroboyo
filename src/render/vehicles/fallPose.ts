import { MathUtils, type Object3D, Quaternion, Vector3 } from 'three';
import type { ImpactSide, SegmentGrid } from '../../sim/collide';
import type { FlightSpot } from '../../sim/flungRider';
import { clearShare } from '../../sim/raycast';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';
import type { Rider } from './rider';
import type { VehicleModel } from './vehicleModel';

const TILT_RAD = 1.35;
const TILT_BY = 0.28;
/** Motor yang rebah bertumpu di setang dan pijakan, bukan di garis tengahnya. */
const LIFT_M = 0.15;
const THROW_M = 1.9;
const THROW_BY = 0.65;
/** Tabrakan parah melontarkan pengendara lebih jauh dan tinggi. */
const HARD_THROW = { far: 1.35, arcM: 1.1 } as const;
const TURN_RAD = 1.5 * Math.PI;
const LYING_M = 0.35;
const TUMBLE_M = 0.62;
/** Pengendara yang terlempar bersalto sekali, dan motornya rebah selama bagian ini dari terbangnya. */
const SALTO_RAD = 2 * Math.PI;
const FLUNG_TILT_BY = 0.5;
const RISE_S = 0.6;
const RISE_FROM_RAD = 0.5;
const RISE_FROM_M = 0.55;
const FORWARD = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

/** Ruang yang dibutuhkan motor dan pengendara saat rebah ke samping. */
const FALL_ROOM_M = 2.4;
/** Yang tertabrak sejauh ini di kiri pasti ada di sisi kiri, misalnya pagar jembatan. */
const LEFT_HIT_M = 0.04;

export interface Fall {
  /** 1 kalau rebah ke kanan. */
  side: 1 | -1;
  hitSide: ImpactSide;
  /** Terlontar jauh oleh tabrakan parah. */
  isFlung: boolean;
}

/** Rebah ke kiri, kecuali ada dinding atau yang baru saja ditabrak di sana. */
export function fallSideOf({ x, y, yaw }: VehicleMotion, grid: SegmentGrid, hitLeftM: number): Fall['side'] {
  if (hitLeftM > LEFT_HIT_M) return 1;
  const [left, up] = [x - Math.sin(yaw) * FALL_ROOM_M, y + Math.cos(yaw) * FALL_ROOM_M];
  return clearShare(grid, x, y, left, up) === 1 ? -1 : 1;
}

const easeOut = (t: number) => 1 - (1 - t) ** 2;

/** Pengendara terlempar dan berguling, motor rebah, lalu keduanya tegak lagi. */
export class FallPose {
  private readonly root: Object3D;
  private readonly body: Object3D;
  private readonly rider: Rider;
  /** Letak pengendara saat duduk, dari titik nol kendaraan. */
  private readonly seat = new Vector3();
  private readonly way = new Vector3();
  private readonly axis = new Vector3();
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  private readonly untilt = new Quaternion();
  private isFlung = false;
  private side = 1;
  private down = 0;
  private flung: FlightSpot | null = null;
  private rising = 0;

  constructor({ root, body }: VehicleModel, rider: Rider) {
    this.root = root;
    this.body = body;
    this.rider = rider;
    this.seat.copy(body.position).add(rider.node.position);
  }

  start({ side, hitSide, isFlung }: Fall): void {
    this.isFlung = isFlung;
    this.side = side;
    // Dinding di depan membuat pengendara terlempar ke samping, bukan menembusnya.
    if (hitSide === 'flank' || this.flung) this.way.copy(FORWARD);
    else this.way.set(0, 0, side);
    this.axis.crossVectors(UP, this.way);
    this.root.add(this.rider.node);
    this.rider.hold(false);
  }

  /** `down` 1 saat baru jatuh, 0 saat berdiri. `flung` letaknya di dunia saat terlempar ke sungai. */
  set(down: number, flung: FlightSpot | null): void {
    const wasOff = this.down > 0 || this.flung !== null;
    if (wasOff && down === 0 && !flung) this.rising = RISE_S;
    this.down = down;
    this.flung = flung;
  }

  /** Dipanggil setelah pose biasa kendaraan dipasang. */
  apply(dt: number): void {
    if (this.flung) this.fly(this.flung);
    else if (this.down > 0) this.tumble(1 - this.down);
    else if (this.rising > 0) this.rise(dt);
  }

  private tumble(passed: number): void {
    const tilt = Math.min(1, passed / TILT_BY) ** 2;
    const thrown = easeOut(Math.min(1, passed / THROW_BY));
    const angle = thrown * TURN_RAD;
    const { far, arcM } = this.isFlung ? HARD_THROW : { far: 1, arcM: 0 };
    this.at.copy(this.seat).addScaledVector(this.way, thrown * THROW_M * far);
    this.at.y = LYING_M + TUMBLE_M * Math.abs(Math.cos(angle)) + arcM * Math.sin(Math.PI * thrown);
    this.turn.setFromAxisAngle(this.axis, angle);
    this.place(tilt * TILT_RAD * this.side, tilt * LIFT_M);
  }

  /** Motornya tertinggal di jalan, pengendaranya mengikuti lintasannya sendiri di dunia. */
  private fly({ x, y, z, spin }: FlightSpot): void {
    const tilt = Math.min(1, spin / FLUNG_TILT_BY) ** 2;
    toScene(this.at, x, y, z).sub(this.root.position).applyAxisAngle(UP, -this.root.rotation.y);
    this.turn.setFromAxisAngle(this.axis, spin * SALTO_RAD);
    this.place(tilt * TILT_RAD * this.side, tilt * LIFT_M);
  }

  private rise(dt: number): void {
    this.rising = Math.max(0, this.rising - dt);
    const left = 1 - easeOut(1 - this.rising / RISE_S);
    this.at.copy(this.seat);
    this.at.z += this.side * RISE_FROM_M * left;
    this.turn.identity();
    this.place(this.side * RISE_FROM_RAD * left, 0);
    if (this.rising > 0) return;
    this.body.add(this.rider.node);
    this.rider.node.position.copy(this.seat).sub(this.body.position);
    this.rider.node.quaternion.identity();
    this.rider.hold(true);
  }

  /** Pengendara ikut `root` yang miring, jadi kemiringan itu dibatalkan dulu. */
  private place(tilt: number, lift: number): void {
    const { node } = this.rider;
    this.root.rotation.x = MathUtils.clamp(this.root.rotation.x + tilt, -TILT_RAD, TILT_RAD);
    this.root.position.y = lift;
    this.untilt.setFromAxisAngle(FORWARD, -this.root.rotation.x);
    this.at.y -= lift;
    node.position.copy(this.at).applyQuaternion(this.untilt);
    node.quaternion.copy(this.untilt).multiply(this.turn);
  }
}
