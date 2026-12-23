import type { ControlInput, VehicleSpec, VehicleState } from './types';

const LOW_ENERGY = 0.15;
const ROADSIDE_FUEL = 0.15;
const PUMP_FILL_S = 5;

export function consumeEnergy(spec: VehicleSpec, s: VehicleState, input: ControlInput, dt: number): void {
  const load = 0.25 + 0.75 * input.throttle * (s.rpm / spec.redlineRpm);
  s.energy = Math.max(0, s.energy - (load * dt) / (spec.tankMinutes * 60 * 0.6));
}

export const isEnergyLow = (s: VehicleState) => s.energy < LOW_ENERGY;

export function fillAtPump(s: VehicleState, dt: number): void {
  s.energy = Math.min(1, s.energy + dt / PUMP_FILL_S);
}

export function addRoadsideFuel(s: VehicleState): void {
  s.energy = Math.min(1, s.energy + ROADSIDE_FUEL);
}
