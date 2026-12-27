import type { Solid } from '../../sim/solidProps';
import type { SolidKind } from '../../sim/solidRules';
import { hash } from '../textures/noise';

export type LampKind = Extract<SolidKind, 'streetLamp' | 'gardenLamp'>;
export const isLampKind = (kind: SolidKind): kind is LampKind =>
  kind === 'streetLamp' || kind === 'gardenLamp';

/** Sebaran cahaya di tanah. Jarak dalam meter dari kepala lampunya, sampai terangnya tinggal seperempat. */
export interface Pool {
  /** Panjang lengan dari tiang ke kepala lampu. */
  armM: number;
  frontM: number;
  backM: number;
  alongM: number;
  power: number;
  /** 0 LED putih, 1 kuning lampu taman. */
  warmth: number;
}

const ROAD: Pool = { armM: 1.65, frontM: 8.5, backM: 4.2, alongM: 13, power: 1, warmth: 0.12 };
/** Tiang berlengan dua juga menerangi trotoar di belakangnya. */
const TWIN: Pool = { ...ROAD, backM: 7 };
const ALLEY: Pool = { armM: 1.08, frontM: 4, backM: 3, alongM: 6.5, power: 0.6, warmth: 0.3 };
const STREET_POOLS: readonly Pool[] = [ROAD, ROAD, TWIN, TWIN, ALLEY];
const round = (reachM: number, power: number, warmth: number): Pool => ({
  armM: 0,
  frontM: reachM,
  backM: reachM,
  alongM: reachM,
  power,
  warmth,
});
const GARDEN_POOLS: readonly Pool[] = [round(4.2, 0.5, 0.8), round(3.8, 0.45, 1), round(5.5, 0.75, 0.92)];

export const poolOf = (kind: LampKind, form: number): Pool =>
  (kind === 'streetLamp' ? STREET_POOLS : GARDEN_POOLS)[form] ?? ROAD;

/** Satu lampu di dunia. Arah dan letaknya di ruang Three: x timur, z selatan. */
export interface Lamp {
  solid: Solid;
  pool: Pool;
  x: number;
  z: number;
  /** Arah lengannya ke jalan. */
  outX: number;
  outZ: number;
  power: number;
  warmth: number;
  isFaulty: boolean;
  /** 0 padam, 1 menyala penuh. Berubah saat roboh atau berkedip. */
  level: number;
}

const DIM = { share: 0.07, power: 0.42 } as const;
const FAULTY_SHARE = 0.018;

/** Tidak ada dua lampu yang sama persis, tapi lampu di satu tempat selalu sama. */
export function lampAt(solid: Solid, kind: LampKind): Lamp {
  const { x, y, yaw, form, scale } = solid;
  const pool = poolOf(kind, form);
  const random = (salt: number) => hash(Math.round(x * 10), Math.round(y * 10), salt);
  const [outX, outZ] = [Math.cos(yaw), -Math.sin(yaw)];
  const isDim = random(31) < DIM.share;
  return {
    solid,
    pool,
    x: x + outX * pool.armM * scale,
    z: -y + outZ * pool.armM * scale,
    outX,
    outZ,
    power: pool.power * (isDim ? DIM.power : 0.84 + 0.3 * random(32)),
    warmth: Math.min(1, Math.max(0, pool.warmth + 0.22 * (random(33) - 0.5))),
    isFaulty: random(34) < FAULTY_SHARE,
    level: 1,
  };
}

/** Lampu rusak meredup beberapa kali berturut-turut, lalu normal lagi. Tidak pernah berkedip cepat. */
const DIPS = [0.3, 0.85, 0.2, 0.2, 1, 0.45] as const;
const DIP_S = 0.42;
const FAULT_EVERY_S = 7;

export function faultyLevel({ x, z }: Lamp, seconds: number): number {
  const into = (seconds + Math.abs(x * 1.7 + z * 0.9)) % FAULT_EVERY_S;
  return DIPS[Math.floor(into / DIP_S)] ?? 1;
}
