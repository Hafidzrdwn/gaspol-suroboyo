import type { VehicleSpec } from '../types';

export const sedulur15: VehicleSpec = {
  id: 'sedulur-15',
  cls: 'car',
  massKg: 1120,
  wheelbaseM: 2.5,
  wheelRadiusM: 0.3,
  dragAreaM2: 0.7,
  rollingCoef: 0.013,
  gripMu: 0.95,
  brakeDecel: 8.8,
  maxSteerRad: 0.6,
  steerRateRadS: 2.2,
  maxLeanRad: 0,
  idleRpm: 850,
  redlineRpm: 6500,
  torqueCurve: [
    [800, 95],
    [2000, 125],
    [4200, 140],
    [6000, 122],
    [6500, 105],
  ],
  drive: { kind: 'geared', ratios: [3.55, 1.95, 1.31, 0.97, 0.78], final: 4.1, shiftSeconds: 0.28 },
  engineBrakeNm: 32,
  tankMinutes: 30,
  hull: [
    [1.35, 0.85],
    [0, 0.85],
    [-1.35, 0.85],
  ],
};
