import { MathUtils, type Object3D, Quaternion, Vector3 } from 'three';
import type { ImpactSide } from '../../sim/collide';
import type { Rider } from './rider';
import type { VehicleModel } from './vehicleModel';

const TILT_RAD = 1.35;
const TILT_BY = 0.28;
/** Motor yang rebah bertumpu di setang dan pijakan, bukan di garis tengahnya. */
const LIFT_M = 0.15;
const THROW_M = 1.9;
const THROW_BY = 0.65;
const TURN_RAD = 1.5 * Math.PI;
const LYING_M = 0.25;
const TUMBLE_M = 0.62;
const RISE_S = 0.6;
const RISE_FROM_RAD = 0.5;
const RISE_FROM_M = 0.55;
const FORWARD = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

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
  private side = 1;
  private down = 0;
  private rising = 0;

  constructor({ root, body }: VehicleModel, rider: Rider) {
    this.root = root;
    this.body = body;
    this.rider = rider;
    this.seat.copy(body.position).add(rider.node.position);
  }

  /** `down` 1 saat baru jatuh, 0 saat berdiri. `side` 1 kalau rebah ke kanan. */
  set(down: number, side: 1 | -1, hitSide: ImpactSide): void {
    if (down > 0 && this.down === 0) {
      this.side = side;
      // Dinding di depan membuat pengendara terlempar ke samping, bukan menembusnya.
      if (hitSide === 'flank') this.way.copy(FORWARD);
      else this.way.set(0, 0, side);
      this.axis.crossVectors(UP, this.way);
      this.root.add(this.rider.node);
      this.rider.hold(false);
    }
    if (down === 0 && this.down > 0) this.rising = RISE_S;
    this.down = down;
  }

  /** Dipanggil setelah pose biasa kendaraan dipasang. */
  apply(dt: number): void {
    if (this.down > 0) this.tumble(1 - this.down);
    else if (this.rising > 0) this.rise(dt);
  }

  private tumble(passed: number): void {
    const tilt = Math.min(1, passed / TILT_BY) ** 2;
    const thrown = easeOut(Math.min(1, passed / THROW_BY));
    const angle = thrown * TURN_RAD;
    this.at.copy(this.seat).addScaledVector(this.way, thrown * THROW_M);
    this.at.y = LYING_M + TUMBLE_M * Math.abs(Math.cos(angle));
    this.turn.setFromAxisAngle(this.axis, angle);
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
