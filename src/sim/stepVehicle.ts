import { consumeEnergy } from './energy';
import { approach, clamp, lag } from './math';
import { driveForce, isRunning } from './powertrain';
import type { ControlInput, StepContext, Surface, VehicleSpec, VehicleState } from './types';

const G = 9.81;
const AIR = 1.2;
const REVERSE_MAX_MS = 5;
const REVERSE_ACCEL = 2.2;
const YAW_RESPONSE_S = 0.12;
const LEAN_RESPONSE_S = 0.22;
const HANDBRAKE_LATERAL = 0.38;
const SURFACE_GRIP: Record<Surface, number> = { asphalt: 1, paving: 0.9, dirt: 0.6 };
const SURFACE_ROLL: Record<Surface, number> = { asphalt: 1, paving: 2, dirt: 6 };

export function createVehicle(spec: VehicleSpec, x = 0, y = 0, yaw = 0): VehicleState {
  return {
    x,
    y,
    yaw,
    speed: 0,
    slip: 0,
    yawRate: 0,
    steerAngle: 0,
    lean: 0,
    gear: 1,
    shiftTimer: 0,
    rpm: spec.idleRpm,
    energy: 1,
    condition: { engine: 1, tires: 1, body: 1 },
    fallTimer: 0,
    wetS: 0,
  };
}

function lateralLimit(spec: VehicleSpec, s: VehicleState, surface: Surface): number {
  const tires = 0.65 + 0.35 * s.condition.tires;
  const grip = spec.gripMu * SURFACE_GRIP[surface] * tires * G;
  return spec.cls === 'bike' ? Math.min(grip, G * Math.tan(spec.maxLeanRad)) : grip;
}

function longitudinal(spec: VehicleSpec, s: VehicleState, input: ControlInput, ctx: StepContext): number {
  const grip = spec.gripMu * SURFACE_GRIP[ctx.surface] * G;
  if (input.brake > 0 && s.speed <= 0.3 && input.throttle === 0 && isRunning(s)) {
    return s.speed > -REVERSE_MAX_MS ? -REVERSE_ACCEL * input.brake : 0;
  }
  const drive = driveForce(spec, s, input, ctx) / spec.massKg;
  const air = (0.5 * AIR * spec.dragAreaM2 * s.speed * Math.abs(s.speed)) / spec.massKg;
  const roll = spec.rollingCoef * SURFACE_ROLL[ctx.surface] * G * Math.sign(s.speed);
  const brake = (input.brake * spec.brakeDecel + (input.handbrake ? 3.5 : 0)) * Math.sign(s.speed);
  return clamp(drive, -grip, grip * 0.62) - air - roll - clamp(brake, -grip, grip);
}

function steering(spec: VehicleSpec, s: VehicleState, input: ControlInput, ctx: StepContext): void {
  const { dt } = ctx;
  const v = Math.abs(s.speed);
  const limit = lateralLimit(spec, s, ctx.surface) * (1 - 0.35 * input.brake);
  const useful = Math.atan((limit * 1.08 * spec.wheelbaseM) / Math.max(v * v, 1));
  const target = -input.steer * Math.min(spec.maxSteerRad, useful);
  s.steerAngle = approach(s.steerAngle, target, spec.steerRateRadS * dt);
  const wanted = (s.speed * Math.tan(s.steerAngle)) / spec.wheelbaseM;
  const maxYaw = limit / Math.max(v, 1);
  const boost = input.handbrake && spec.cls === 'car' ? 1.5 : 1;
  s.yawRate = lag(s.yawRate, clamp(wanted * boost, -maxYaw * boost, maxYaw * boost), dt, YAW_RESPONSE_S);
  const hold = limit * (input.handbrake && spec.cls === 'car' ? HANDBRAKE_LATERAL : 1);
  s.slip = approach(s.slip - s.speed * s.yawRate * dt, 0, hold * dt);
  s.lean = lag(s.lean, spec.cls === 'bike' ? Math.atan((v * s.yawRate) / G) : 0, dt, LEAN_RESPONSE_S);
}

export function stepVehicle(spec: VehicleSpec, s: VehicleState, input: ControlInput, ctx: StepContext): void {
  const { dt } = ctx;
  const before = s.speed;
  s.speed += longitudinal(spec, s, input, ctx) * dt;
  if (input.throttle === 0 && before * s.speed < 0) s.speed = 0;
  steering(spec, s, input, ctx);
  consumeEnergy(spec, s, input, dt);
  s.wetS = Math.max(0, s.wetS - dt);
  s.yaw += s.yawRate * dt;
  s.x += (s.speed * Math.cos(s.yaw) - s.slip * Math.sin(s.yaw)) * dt;
  s.y += (s.speed * Math.sin(s.yaw) + s.slip * Math.cos(s.yaw)) * dt;
}
