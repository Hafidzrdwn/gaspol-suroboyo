import type { Basin } from '../sim/basin';
import { createImpact, resolveWalls, type SegmentGrid } from '../sim/collide';
import { applyImpact, wearTires } from '../sim/damage';
import { shouldFall, standUp, startFall, stepFall } from '../sim/fall';
import { lag } from '../sim/math';
import { createRide, stepRide } from '../sim/ride';
import type { Bump, RoughRoad } from '../sim/roughRoad';
import type { SolidGrid } from '../sim/solidProps';
import { createVehicle, stepVehicle } from '../sim/stepVehicle';
import type { ControlInput, StepContext, Surface, VehicleSpec, VehicleState } from '../sim/types';
import type { Pose } from '../world/roadPose';
import { STEP_S } from './loop';
import { RiverFall, soakEngine } from './riverFall';
import { VISUAL_KEYS, type VisualState, visualOf } from './visualState';

const ACCEL_SMOOTH_S = 0.06;

export interface DriveWorld {
  grid: SegmentGrid;
  /** Pohon, tiang, dan benda jalan yang bisa ditabrak. */
  solids?: SolidGrid;
  /** Polisi tidur dan lubang di aspal. */
  rough?: RoughRoad;
  /** Kalimas. */
  river?: Basin;
  start: Pose;
  surfaceAt(x: number, y: number): Surface;
  /** Tinggi tanah untuk tampilan, misalnya trotoar. Tidak memengaruhi fisika. */
  heightAt?(x: number, y: number): number;
  /** Banyaknya debu di permukaan jalan, 0 sampai 1. */
  dustAt?(x: number, y: number): number;
  /** Tempat aman terdekat saat pemain menekan pulihkan. */
  recover(from: Pose): Pose;
  /** Tepi jalan di darat, tempat kendaraan yang tercebur diangkat. */
  rescue?(from: Pose): Pose;
  /** Dipanggil tiap frame dengan posisi pemain dan jam sim, untuk memperbarui dunia di sekitarnya. */
  visit?(x: number, y: number, seconds: number): void;
  /** Mengatur seberapa jauh dunia dimuat. */
  setReach?(chunkRadius: number): void;
  /** Benar selama bagian dunia di sekitar pemain masih diunduh atau disiapkan. */
  isLoading?(): boolean;
}

export class DriveSession {
  readonly world: DriveWorld;
  spec: VehicleSpec;
  state: VehicleState;
  manualShift = false;
  /** Lama permainan berjalan menurut sim. */
  seconds = 0;
  /** Bertambah tiap kendaraan dipindah, jadi kamera tahu kapan harus ikut melompat. */
  moves = 0;
  private hasConsequences = true;
  readonly impact = createImpact();
  readonly river: RiverFall;
  /** Lubang atau polisi tidur yang baru diinjak di langkah terakhir. */
  bump: Bump | null = null;
  private readonly ride = createRide();
  readonly visual: VisualState;
  private readonly previous: VisualState;
  private readonly current: VisualState;
  private readonly context: StepContext = { dt: STEP_S, surface: 'asphalt', autoShift: true };

  constructor(world: DriveWorld, spec: VehicleSpec) {
    this.world = world;
    this.spec = spec;
    this.river = new RiverFall(world.river);
    this.state = createVehicle(spec, world.start.x, world.start.y, world.start.yaw);
    this.visual = visualOf(this.state);
    this.previous = visualOf(this.state);
    this.current = visualOf(this.state);
  }

  get surface(): Surface {
    return this.context.surface;
  }

  get canShift(): boolean {
    return this.spec.drive.kind === 'geared';
  }

  get isDown(): boolean {
    return this.state.fallTimer > 0;
  }

  /** Tidak ada yang memegang kemudi: tergeletak, tercebur, atau sedang ditolong. */
  get isHelpless(): boolean {
    return this.isDown || this.river.isFalling || this.river.isHolding;
  }

  /** Sakelar "Bensin dan kerusakan". Saat mati, kendaraan selalu utuh dan penuh. */
  useConsequences(on: boolean): void {
    this.hasConsequences = on;
    if (!on) Object.assign(this.state, { energy: 1, condition: { engine: 1, tires: 1, body: 1 }, wetS: 0 });
  }

  /** Memindahkan kendaraan. Bensin dan kondisi tetap, kecuali kendaraannya diganti. */
  respawn({ x, y, yaw }: Pose, spec = this.spec): void {
    const { energy, condition, wetS } = this.state;
    const isSame = spec.id === this.spec.id;
    this.spec = spec;
    this.state = createVehicle(spec, x, y, yaw);
    if (isSame) Object.assign(this.state, { energy, condition, wetS });
    this.river.clear();
    this.settle();
  }

  step(input: ControlInput): void {
    const { state, world, river } = this;
    Object.assign(this.previous, this.current);
    this.seconds += STEP_S;
    world.solids?.advance(STEP_S, state.x, state.y);
    if (river.isHolding) this.waitForRescue();
    else if (this.isDown) this.waitToStand();
    else this.move(input);
  }

  private move(input: ControlInput): void {
    const { spec, state, world, context, impact, river } = this;
    const speedBefore = state.speed;
    context.surface = world.surfaceAt(state.x, state.y);
    context.autoShift = !(this.manualShift && this.canShift);
    impact.speed = 0;
    if (river.fall(spec, state, impact, STEP_S)) stepVehicle(spec, state, input, context);
    if (!river.isClearOfRoad) {
      resolveWalls(spec, state, world.grid, impact);
      world.solids?.resolve(spec, state, impact);
    }
    this.bump = river.isFalling ? null : (world.rough?.cross(spec, state, this.hasConsequences) ?? null);
    stepRide(this.ride, world.rough, spec, state, STEP_S);
    if (this.hasConsequences) this.applyConsequences();
    else state.energy = 1;
    this.show();
    const accel = (state.speed - speedBefore) / STEP_S;
    this.current.forwardAccel = lag(this.current.forwardAccel, accel, STEP_S, ACCEL_SMOOTH_S);
    this.current.lateralAccel = state.speed * state.yawRate;
  }

  /** Menyalin keadaan sim untuk digambar. */
  private show(): void {
    const { state, current, ride, river } = this;
    for (const key of VISUAL_KEYS) if (key in state) current[key] = state[key as keyof Pose];
    current.flightS = river.flightS;
    if (river.isFalling) {
      const { z, pitch, roll } = river.plunge;
      Object.assign(current, { drop: z, nose: pitch, lean: -roll, heave: 0, dip: 0 });
    } else Object.assign(current, { drop: 0, nose: ride.nose, heave: ride.heave, dip: ride.dip });
  }

  private applyConsequences(): void {
    const { spec, state, impact, river } = this;
    applyImpact(state.condition, impact);
    wearTires(state.condition, state.slip, STEP_S);
    if (river.isFalling || !shouldFall(spec, state, impact)) return;
    if (!river.fling(spec, state, impact)) startFall(state);
  }

  private waitToStand(): void {
    const { state, world } = this;
    this.calm();
    if (!stepFall(state, STEP_S)) return;
    const { x, y, yaw } = world.recover(state);
    standUp(state, x, y, yaw);
    this.settle();
  }

  /** Tenggelam, atau pengendaranya mengapung, sampai diangkat ke darat. */
  private waitForRescue(): void {
    const { state, world, river, spec } = this;
    this.calm();
    const hasSunk = river.isFalling;
    const isLifted = river.wait(spec, state, this.impact, STEP_S);
    this.show();
    if (!isLifted) return;
    this.respawn((hasSunk && world.rescue?.(state)) || world.recover(state));
    if (hasSunk && this.hasConsequences) soakEngine(this.state);
  }

  private calm(): void {
    this.impact.speed = 0;
    this.bump = null;
    this.current.forwardAccel = 0;
    this.current.lateralAccel = 0;
  }

  /** Setelah dipindah, tidak ada gerak yang perlu dihaluskan. */
  private settle(): void {
    this.moves++;
    Object.assign(this.ride, createRide());
    for (const visual of [this.previous, this.current, this.visual])
      Object.assign(visual, visualOf(this.state));
  }

  interpolate(alpha: number): VisualState {
    for (const key of VISUAL_KEYS) {
      this.visual[key] = this.previous[key] + (this.current[key] - this.previous[key]) * alpha;
    }
    return this.visual;
  }
}
