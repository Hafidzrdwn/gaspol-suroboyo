import { createImpact, resolveWalls, type SegmentGrid } from '../sim/collide';
import { applyImpact, wearTires } from '../sim/damage';
import { shouldFall, standUp, startFall, stepFall } from '../sim/fall';
import { lag } from '../sim/math';
import { createRide, stepRide } from '../sim/ride';
import type { Bump, RoughRoad } from '../sim/roughRoad';
import type { SolidGrid } from '../sim/solidProps';
import { createVehicle, stepVehicle } from '../sim/stepVehicle';
import type { ControlInput, StepContext, Surface, VehicleSpec, VehicleState } from '../sim/types';
import { STEP_S } from './loop';

const ACCEL_SMOOTH_S = 0.06;

export interface Pose {
  x: number;
  y: number;
  yaw: number;
}

export interface DriveWorld {
  grid: SegmentGrid;
  /** Pohon, tiang, dan benda jalan yang bisa ditabrak. */
  solids?: SolidGrid;
  /** Polisi tidur dan lubang di aspal. */
  rough?: RoughRoad;
  start: Pose;
  surfaceAt(x: number, y: number): Surface;
  /** Tinggi tanah untuk tampilan, misalnya trotoar. Tidak memengaruhi fisika. */
  heightAt?(x: number, y: number): number;
  /** Tempat aman terdekat saat pemain menekan pulihkan. */
  recover(from: Pose): Pose;
  /** Dipanggil tiap frame dengan posisi pemain dan jam sim, untuk memperbarui dunia di sekitarnya. */
  visit?(x: number, y: number, seconds: number): void;
  /** Mengatur seberapa jauh dunia dimuat. */
  setReach?(chunkRadius: number): void;
  /** Benar selama bagian dunia di sekitar pemain masih diunduh atau disiapkan. */
  isLoading?(): boolean;
}

/** Keadaan yang digambar, hasil interpolasi dua langkah sim. */
export interface VisualState extends Pose {
  speed: number;
  slip: number;
  steerAngle: number;
  lean: number;
  forwardAccel: number;
  lateralAccel: number;
  /** Naik turun dan mendongaknya kendaraan di polisi tidur dan lubang. */
  heave: number;
  nose: number;
  /** Amblasnya badan di atas lubang. */
  dip: number;
}

const visualOf = (s: VehicleState): VisualState => ({
  x: s.x,
  y: s.y,
  yaw: s.yaw,
  speed: s.speed,
  slip: s.slip,
  steerAngle: s.steerAngle,
  lean: s.lean,
  forwardAccel: 0,
  lateralAccel: 0,
  heave: 0,
  nose: 0,
  dip: 0,
});
const VISUAL_KEYS = Object.keys(visualOf({} as VehicleState)) as Array<keyof VisualState>;

export class DriveSession {
  readonly world: DriveWorld;
  spec: VehicleSpec;
  state: VehicleState;
  manualShift = false;
  /** Lama permainan berjalan menurut sim. */
  seconds = 0;
  private hasConsequences = true;
  readonly impact = createImpact();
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

  /** Sakelar "Bensin dan kerusakan". Saat mati, kendaraan selalu utuh dan penuh. */
  useConsequences(on: boolean): void {
    this.hasConsequences = on;
    if (!on) Object.assign(this.state, { energy: 1, condition: { engine: 1, tires: 1, body: 1 } });
  }

  /** Memindahkan kendaraan. Bensin dan kondisi tetap, kecuali kendaraannya diganti. */
  respawn({ x, y, yaw }: Pose, spec = this.spec): void {
    const { energy, condition } = this.state;
    const isSame = spec.id === this.spec.id;
    this.spec = spec;
    this.state = createVehicle(spec, x, y, yaw);
    if (isSame) Object.assign(this.state, { energy, condition });
    this.settle();
  }

  step(input: ControlInput): void {
    const { spec, state, world, context, current } = this;
    Object.assign(this.previous, current);
    this.seconds += STEP_S;
    world.solids?.advance(STEP_S, state.x, state.y);
    if (this.isDown) {
      this.waitToStand();
      return;
    }
    const speedBefore = state.speed;
    context.surface = world.surfaceAt(state.x, state.y);
    context.autoShift = !(this.manualShift && this.canShift);
    stepVehicle(spec, state, input, context);
    resolveWalls(spec, state, world.grid, this.impact);
    world.solids?.resolve(spec, state, this.impact);
    this.bump = world.rough?.cross(spec, state, this.hasConsequences) ?? null;
    stepRide(this.ride, world.rough, spec, state, STEP_S);
    if (this.hasConsequences) this.applyConsequences();
    else state.energy = 1;
    for (const key of VISUAL_KEYS) if (key in state) current[key] = state[key as keyof Pose];
    const accel = (state.speed - speedBefore) / STEP_S;
    current.forwardAccel = lag(current.forwardAccel, accel, STEP_S, ACCEL_SMOOTH_S);
    current.lateralAccel = state.speed * state.yawRate;
    current.heave = this.ride.heave;
    current.nose = this.ride.nose;
    current.dip = this.ride.dip;
  }

  private applyConsequences(): void {
    const { spec, state, impact } = this;
    applyImpact(state.condition, impact);
    wearTires(state.condition, state.slip, STEP_S);
    if (shouldFall(spec, state, impact)) startFall(state);
  }

  private waitToStand(): void {
    const { state, world, current } = this;
    this.impact.speed = 0;
    this.bump = null;
    current.forwardAccel = 0;
    current.lateralAccel = 0;
    if (!stepFall(state, STEP_S)) return;
    const { x, y, yaw } = world.recover(state);
    standUp(state, x, y, yaw);
    this.settle();
  }

  /** Setelah dipindah, tidak ada gerak yang perlu dihaluskan. */
  private settle(): void {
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
