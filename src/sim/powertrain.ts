import { clamp } from './math';
import type { ControlInput, StepContext, VehicleSpec, VehicleState } from './types';

const RAD_S_TO_RPM = 60 / (2 * Math.PI);
const DRIVELINE_EFFICIENCY = 0.88;
const UPSHIFT_AT = 0.93;
const DOWNSHIFT_AT = 0.42;
const LAUNCH_RPM_AT = 0.45;
const COUGH_POWER = 0.2;

export function torqueAt(curve: VehicleSpec['torqueCurve'], rpm: number): number {
  const first = curve[0]!;
  const last = curve[curve.length - 1]!;
  if (rpm <= first[0]) return first[1];
  if (rpm >= last[0]) return 0;
  const i = curve.findIndex(([r]) => r > rpm);
  const [r0, t0] = curve[i - 1]!;
  const [r1, t1] = curve[i]!;
  return t0 + ((t1 - t0) * (rpm - r0)) / (r1 - r0);
}

function updateGear(spec: VehicleSpec, s: VehicleState, input: ControlInput, ctx: StepContext): void {
  if (spec.drive.kind !== 'geared') return;
  s.shiftTimer = Math.max(0, s.shiftTimer - ctx.dt);
  if (s.shiftTimer > 0) return;
  const top = spec.drive.ratios.length;
  const auto = s.rpm > spec.redlineRpm * UPSHIFT_AT ? 1 : s.rpm < spec.redlineRpm * DOWNSHIFT_AT ? -1 : 0;
  const next = clamp(s.gear + (ctx.autoShift ? auto : input.shift), 1, top);
  if (next === s.gear) return;
  const nextRpm = s.rpm * (spec.drive.ratios[next - 1]! / spec.drive.ratios[s.gear - 1]!);
  if (next < s.gear && nextRpm > spec.redlineRpm * (ctx.autoShift ? UPSHIFT_AT - 0.08 : 1.02)) return;
  s.gear = next;
  s.shiftTimer = spec.drive.shiftSeconds;
}

function overallRatio(spec: VehicleSpec, s: VehicleState, throttle: number, wheelRpm: number): number {
  const d = spec.drive;
  if (d.kind === 'direct') return d.ratio;
  if (d.kind === 'geared') return d.ratios[s.gear - 1]! * d.final;
  const targetRpm = spec.redlineRpm * (0.42 + 0.42 * throttle);
  return clamp(targetRpm / Math.max(wheelRpm, 1), d.ratioHigh * d.final, d.ratioLow * d.final);
}

/** Mesin basah batuk-batuk, makin jarang saat mulai kering. */
const isCoughing = ({ wetS }: VehicleState) =>
  wetS > 0 && Math.sin(wetS * 7.3) + Math.sin(wetS * 4.1) > 1.2 - wetS / 20;

export const isRunning = ({ energy, condition }: VehicleState) => energy > 0 && condition.engine > 0;

export function driveForce(
  spec: VehicleSpec,
  s: VehicleState,
  input: ControlInput,
  ctx: StepContext,
): number {
  updateGear(spec, s, input, ctx);
  const wheelRpm = (Math.max(s.speed, 0) / spec.wheelRadiusM) * RAD_S_TO_RPM;
  const ratio = overallRatio(spec, s, input.throttle, wheelRpm);
  const running = isRunning(s);
  const launchRpm = spec.idleRpm + input.throttle * (spec.redlineRpm * LAUNCH_RPM_AT - spec.idleRpm);
  s.rpm = running ? clamp(Math.max(wheelRpm * ratio, launchRpm), spec.idleRpm, spec.redlineRpm) : 0;
  if (!running || s.shiftTimer > 0) return 0;
  const power = (0.4 + 0.6 * s.condition.engine) * (isCoughing(s) ? COUGH_POWER : 1);
  const limited = wheelRpm * ratio >= spec.redlineRpm;
  const push = limited ? 0 : torqueAt(spec.torqueCurve, s.rpm) * input.throttle * power;
  const drag = s.speed > 1 ? spec.engineBrakeNm * (1 - input.throttle) * (s.rpm / spec.redlineRpm) : 0;
  return ((push - drag) * ratio * DRIVELINE_EFFICIENCY * (1 - input.clutch)) / spec.wheelRadiusM;
}
