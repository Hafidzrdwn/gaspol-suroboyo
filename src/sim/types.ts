export type VehicleClass = 'car' | 'bike';
export type Surface = 'asphalt' | 'paving' | 'dirt';

export interface ControlInput {
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  clutch: number;
  shift: -1 | 0 | 1;
}

export interface GearedDrive {
  kind: 'geared';
  ratios: readonly number[];
  final: number;
  shiftSeconds: number;
}

export interface CvtDrive {
  kind: 'cvt';
  ratioLow: number;
  ratioHigh: number;
  final: number;
}

export interface DirectDrive {
  kind: 'direct';
  ratio: number;
}

export interface VehicleSpec {
  id: string;
  cls: VehicleClass;
  massKg: number;
  wheelbaseM: number;
  wheelRadiusM: number;
  dragAreaM2: number;
  rollingCoef: number;
  gripMu: number;
  brakeDecel: number;
  maxSteerRad: number;
  steerRateRadS: number;
  maxLeanRad: number;
  idleRpm: number;
  redlineRpm: number;
  torqueCurve: ReadonlyArray<readonly [rpm: number, newtonMetre: number]>;
  drive: GearedDrive | CvtDrive | DirectDrive;
  engineBrakeNm: number;
  tankMinutes: number;
  hull: ReadonlyArray<readonly [forwardM: number, radiusM: number]>;
}

export interface Condition {
  engine: number;
  tires: number;
  body: number;
}

export interface VehicleState {
  x: number;
  y: number;
  yaw: number;
  speed: number;
  slip: number;
  yawRate: number;
  steerAngle: number;
  lean: number;
  gear: number;
  shiftTimer: number;
  rpm: number;
  energy: number;
  condition: Condition;
  fallTimer: number;
  /** Sisa waktu mesin tersendat karena habis terendam. */
  wetS: number;
}

export interface StepContext {
  dt: number;
  surface: Surface;
  autoShift: boolean;
}
