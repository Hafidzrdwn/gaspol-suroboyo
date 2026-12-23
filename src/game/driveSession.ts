import { createImpact, resolveWalls, type SegmentGrid } from '../sim/collide';
import { lag } from '../sim/math';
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
  start: Pose;
  surfaceAt(x: number, y: number): Surface;
  /** Tempat aman terdekat saat pemain menekan pulihkan. */
  recover(from: Pose): Pose;
  /** Dipanggil tiap frame dengan posisi pemain, untuk memuat dunia di sekitarnya. */
  visit?(x: number, y: number): void;
  /** Mengatur seberapa jauh dunia dimuat. */
  setReach?(chunkRadius: number): void;
}

/** Keadaan yang digambar, hasil interpolasi dua langkah sim. */
export interface VisualState extends Pose {
  speed: number;
  slip: number;
  steerAngle: number;
  lean: number;
  forwardAccel: number;
  lateralAccel: number;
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
});
const VISUAL_KEYS = Object.keys(visualOf({} as VehicleState)) as Array<keyof VisualState>;

export class DriveSession {
  readonly world: DriveWorld;
  spec: VehicleSpec;
  state: VehicleState;
  manualShift = false;
  readonly impact = createImpact();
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

  /** Memindahkan kendaraan, atau menggantinya kalau `spec` diisi. */
  respawn({ x, y, yaw }: Pose, spec = this.spec): void {
    this.spec = spec;
    this.state = createVehicle(spec, x, y, yaw);
    for (const visual of [this.previous, this.current, this.visual])
      Object.assign(visual, visualOf(this.state));
  }

  step(input: ControlInput): void {
    const { spec, state, world, context, current } = this;
    Object.assign(this.previous, current);
    const speedBefore = state.speed;
    context.surface = world.surfaceAt(state.x, state.y);
    context.autoShift = !(this.manualShift && this.canShift);
    stepVehicle(spec, state, input, context);
    resolveWalls(spec, state, world.grid, this.impact);
    for (const key of VISUAL_KEYS) if (key in state) current[key] = state[key as keyof Pose];
    const accel = (state.speed - speedBefore) / STEP_S;
    current.forwardAccel = lag(current.forwardAccel, accel, STEP_S, ACCEL_SMOOTH_S);
    current.lateralAccel = state.speed * state.yawRate;
  }

  interpolate(alpha: number): VisualState {
    for (const key of VISUAL_KEYS) {
      this.visual[key] = this.previous[key] + (this.current[key] - this.previous[key]) * alpha;
    }
    return this.visual;
  }
}
