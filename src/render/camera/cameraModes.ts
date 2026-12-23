import type { VehicleClass } from '../../sim/types';

export const CAMERA_MODES = ['chase', 'far', 'rider', 'wheel'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];
export type FollowMode = 'chase' | 'far';

export const FOV_DEG: Record<CameraMode, { still: number; fast: number }> = {
  chase: { still: 58, fast: 72 },
  far: { still: 55, fast: 66 },
  rider: { still: 70, fast: 84 },
  wheel: { still: 68, fast: 86 },
};
/** Kecepatan saat FOV mencapai nilai terlebarnya. */
export const FULL_SPEED_MS: Record<VehicleClass, number> = { bike: 25, car: 42 };

export const isFollow = (mode: CameraMode): mode is FollowMode => mode === 'chase' || mode === 'far';

export function nextMode(mode: CameraMode): CameraMode {
  return CAMERA_MODES[(CAMERA_MODES.indexOf(mode) + 1) % CAMERA_MODES.length]!;
}

/** Arah pandang tambahan dari pemain. Yaw positif ke kiri, pitch positif ke atas. */
export interface LookOffset {
  yaw: number;
  pitch: number;
  behind: boolean;
}

/** Setelan kenyamanan, bisa diubah saat berjalan. */
export interface CameraFeel {
  /** 0 mematikan guncangan. */
  shake: number;
  fovOffsetDeg: number;
  /** Bagian kemiringan motor yang ikut memiringkan cakrawala. */
  horizonTilt: number;
}

export const defaultFeel = (): CameraFeel => ({
  shake: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1,
  fovOffsetDeg: 0,
  horizonTilt: 0.6,
});
