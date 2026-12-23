import type { VehicleSpec } from '../types';

export const semanggi110: VehicleSpec = {
  id: 'semanggi-110',
  cls: 'bike',
  massKg: 160,
  wheelbaseM: 1.26,
  wheelRadiusM: 0.27,
  dragAreaM2: 0.46,
  rollingCoef: 0.016,
  gripMu: 0.88,
  brakeDecel: 7,
  maxSteerRad: 0.7,
  steerRateRadS: 3,
  maxLeanRad: 0.72,
  idleRpm: 1700,
  redlineRpm: 9000,
  torqueCurve: [
    [1700, 5.4],
    [4000, 8],
    [6000, 8.8],
    [7500, 8.2],
    [9000, 6],
  ],
  drive: { kind: 'cvt', ratioLow: 2.1, ratioHigh: 0.8, final: 10.2 },
  engineBrakeNm: 2.2,
  tankMinutes: 25,
  hull: [
    [0.55, 0.38],
    [-0.45, 0.38],
  ],
};
