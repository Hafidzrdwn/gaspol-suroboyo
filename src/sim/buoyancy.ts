import { BANK_LIP_M, type Basin, isVoid, RIVER_BED_M, WATER_LEVEL_M } from './basin';
import { clamp } from './math';
import type { VehicleClass, VehicleSpec, VehicleState } from './types';

export const G = 9.81;
/** Pegas dan peredam di tiap titik tumpu, per satuan massa. */
const TREAD = { stiffness: 250, damping: 14 } as const;
/** Daya apung dibanding bobot saat terendam penuh: masih kedap, dan sudah kemasukan air. */
const FLOAT = { dry: 2.8, flooded: 0.84 } as const;
/** Ujung yang bermesin lebih dulu kemasukan air. */
const ENGINE_END_FLOODS = 1.4;

interface Buoy {
  /** Setengah jarak roda kiri dan kanan, dan tinggi badan yang mengapung. */
  halfTrackM: number;
  heightM: number;
  clearanceM: number;
  /** Titik berat dari tengah, ke arah mesin. */
  engineAheadM: number;
  /** Jari-jari girasi untuk mengangguk dan berguling. */
  pitchArmM: number;
  rollArmM: number;
  floodS: number;
  /** Motor tanpa pijakan langsung oleng. */
  tipsRadS: number;
}
export const BUOYS: Record<VehicleClass, Buoy> = {
  car: {
    halfTrackM: 0.72,
    heightM: 1.15,
    clearanceM: 0.16,
    engineAheadM: 0.22,
    pitchArmM: 1.15,
    rollArmM: 0.62,
    floodS: 3.2,
    tipsRadS: 0,
  },
  bike: {
    halfTrackM: 0.14,
    heightM: 0.75,
    clearanceM: 0.14,
    engineAheadM: -0.12,
    pitchArmM: 0.5,
    rollArmM: 0.32,
    floodS: 0.4,
    tipsRadS: 0.6,
  },
};

/** Titik tumpu dari tengah kendaraan. Empat roda di sudut, lalu kolong di sumbunya. */
const WHEELS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;
const BELLY = [0.55, 0.1, -0.35] as const;

/** Yang menentukan tumpuan kendaraan: tinggi, kemiringan, dan air di dalamnya. */
interface Tilt {
  z: number;
  climb: number;
  pitch: number;
  pitchRate: number;
  roll: number;
  rollRate: number;
  flood: number;
}

/** Jumlah gaya dari semua titik tumpu dalam satu langkah. */
interface Support {
  lift: number;
  pitch: number;
  roll: number;
  wheels: number;
  touching: number;
  /** Bagian badan yang terendam. */
  wet: number;
}
export const support: Support = { lift: 0, pitch: 0, roll: 0, wheels: 0, touching: 0, wet: 0 };

/** Tinggi tanah, lantai jembatan, atau dasar sungai di satu titik kendaraan. */
function floorAt(basin: Basin, s: VehicleState, ahead: number, left: number, z: number): number {
  const [cos, sin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  return isVoid(basin, s.x + cos * ahead - sin * left, s.y + sin * ahead + cos * left, z) ? RIVER_BED_M : 0;
}

/** Ada roda yang tidak lagi berpijak. */
export function isOverEdge(spec: VehicleSpec, s: VehicleState, basin: Basin): boolean {
  const [halfM, sideM] = [spec.wheelbaseM / 2, BUOYS[spec.cls].halfTrackM];
  return WHEELS.some(([ahead, left]) => floorAt(basin, s, ahead * halfM, left * sideM, 0) < 0);
}

function press(p: Tilt, floorM: number, ahead: number, left: number, z: number): boolean {
  const deep = floorM - z;
  // Lebih dalam dari bibir tanggul berarti sudah di sampingnya, bukan di atasnya.
  if (deep <= 0 || deep > -BANK_LIP_M) return false;
  const rising = p.climb + ahead * p.pitchRate + left * p.rollRate;
  addForce(Math.max(0, TREAD.stiffness * deep - TREAD.damping * rising), ahead, left);
  support.touching++;
  return floorM === 0;
}

function addForce(force: number, ahead: number, left: number): void {
  support.lift += force;
  support.pitch += force * ahead;
  support.roll += force * left;
}

/** Mengumpulkan tumpuan roda, kolong, dan daya apung. */
export function gather(p: Tilt, spec: VehicleSpec, s: VehicleState, basin: Basin): void {
  const buoy = BUOYS[spec.cls];
  Object.assign(support, { lift: 0, pitch: 0, roll: 0, wheels: 0, touching: 0, wet: 0 });
  const [sinPitch, sinRoll] = [Math.sin(p.pitch), Math.sin(p.roll)];
  for (const [front, side] of WHEELS) {
    const [ahead, left] = [(front * spec.wheelbaseM) / 2, side * buoy.halfTrackM];
    const z = p.z + ahead * sinPitch + left * sinRoll;
    if (press(p, floorAt(basin, s, ahead, left, z), ahead, left, z)) support.wheels++;
    const under = clamp((WATER_LEVEL_M - z) / buoy.heightM, 0, 1);
    if (under === 0) continue;
    const isEngineEnd = front * buoy.engineAheadM > 0;
    // Kabin yang masih kedap menahan air di awal, lalu kalah cepat.
    const flood = Math.min(1, p.flood ** 2 * (isEngineEnd ? ENGINE_END_FLOODS : 1));
    addForce((G / 4) * under * (FLOAT.dry + (FLOAT.flooded - FLOAT.dry) * flood), ahead, left);
    support.wet += under / 4;
  }
  for (const share of BELLY) {
    const ahead = share * spec.wheelbaseM;
    const z = p.z + ahead * sinPitch + buoy.clearanceM;
    press(p, floorAt(basin, s, ahead, 0, z), ahead, 0, z);
  }
}
