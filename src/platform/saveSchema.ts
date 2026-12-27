import type { Detected, FpsMode, QualityMode } from '../game/tierPicker';
import type { TimeChoice } from '../game/worldClock';
import type { InputDevice } from '../input/inputSource';
import type { TouchLayout } from '../input/touch/touchInput';
import { CAMERA_MODES, type CameraMode } from '../render/camera/cameraModes';
import { TIERS } from '../render/quality';
import type { Condition, VehicleClass } from '../sim/types';
import { prefersStillness } from './stillness';

export type Shifting = 'auto' | 'manual';
/** `look` hanya tampilannya, `feel` juga mesin dan pengendaranya. */
export type HeatMode = 'off' | 'look' | 'feel';
/** `quiet` empat dari sepuluh kendaraan saat ramai. */
export type TrafficAmount = 'off' | 'quiet' | 'busy';
export type PlaceNames = 'off' | 'important' | 'all';

export interface Settings {
  shifting: Record<VehicleClass, Record<InputDevice, Shifting>>;
  camera: Record<VehicleClass, CameraMode>;
  cameraShake: boolean;
  /** Getaran HP dan gamepad. */
  vibration: boolean;
  touchLayout: TouchLayout;
  touchScale: number;
  touchMirrored: boolean;
  time: TimeChoice;
  heat: HeatMode;
  /** Nama tempat saat berkendara, di dunia dan di peta kecil. */
  placeNames: PlaceNames;
  traffic: TrafficAmount;
  quality: QualityMode;
  fps: FpsMode;
  /** Hasil terakhir pencarian otomatis, supaya pembukaan berikutnya langsung tepat. */
  detected: Detected | null;
  /** Bensin berkurang, benturan merusak, dan motor bisa jatuh. */
  wearAndFuel: boolean;
  hintsDone: boolean;
}

export interface VehicleRecord {
  energy: number;
  condition: Condition;
  paint: string;
}

export interface SaveV1 {
  version: 1;
  vehicleId: string;
  /** Kosong sampai pemain pertama kali berkendara. */
  vehicles: Record<string, VehicleRecord>;
  position: { x: number; y: number; yaw: number };
  landmarks: string[];
  bestSeconds: Record<string, number>;
  unlocked: string[];
  settings: Settings;
}

export const TOUCH_SCALE = { min: 0.8, max: 1.3 } as const;
const FIRST_VEHICLE = 'semanggi-110';
const MAP_REACH_M = 20_000;
const PAINT = /^#[0-9a-f]{6}$/i;

type Fields = Record<string, unknown>;
const fieldsOf = (value: unknown): Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : {};
const numberOr = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const booleanOr = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.find((option) => option === value) ?? fallback;
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
const mapFields = <T>(value: unknown, read: (item: unknown) => T): Record<string, T> =>
  Object.fromEntries(Object.entries(fieldsOf(value)).map(([key, item]) => [key, read(item)]));

function readShifting(value: unknown): Record<InputDevice, Shifting> {
  const fields = fieldsOf(value);
  const read = (device: InputDevice) => oneOf(fields[device], ['auto', 'manual'], 'auto');
  return { keyboard: read('keyboard'), gamepad: read('gamepad'), touch: read('touch') };
}

function readDetected(value: unknown): Detected | null {
  const { tier, fps } = fieldsOf(value);
  const known = TIERS.find((name) => name === tier);
  return known && (fps === 30 || fps === 60) ? { tier: known, fps } : null;
}

function readSettings(value: unknown): Settings {
  const fields = fieldsOf(value);
  const [shifting, camera] = [fieldsOf(fields.shifting), fieldsOf(fields.camera)];
  return {
    shifting: { bike: readShifting(shifting.bike), car: readShifting(shifting.car) },
    camera: {
      bike: oneOf(camera.bike, CAMERA_MODES, 'chase'),
      car: oneOf(camera.car, CAMERA_MODES, 'chase'),
    },
    cameraShake: booleanOr(fields.cameraShake, !prefersStillness()),
    vibration: booleanOr(fields.vibration, true),
    touchLayout: oneOf(fields.touchLayout, ['buttons', 'wheel', 'tilt'], 'buttons'),
    touchScale: numberOr(fields.touchScale, 1, TOUCH_SCALE.min, TOUCH_SCALE.max),
    touchMirrored: booleanOr(fields.touchMirrored, false),
    time: oneOf(fields.time, ['auto', 'subuh', 'siang', 'sore', 'malam'], 'auto'),
    heat: oneOf(fields.heat, ['off', 'look', 'feel'], 'feel'),
    traffic: oneOf(fields.traffic, ['off', 'quiet', 'busy'], 'busy'),
    placeNames: oneOf(fields.placeNames, ['off', 'important', 'all'], 'important'),
    quality: oneOf(fields.quality, ['auto', ...TIERS], 'auto'),
    fps: oneOf(fields.fps, ['auto', '30', '60'], 'auto'),
    detected: readDetected(fields.detected),
    wearAndFuel: booleanOr(fields.wearAndFuel, true),
    hintsDone: booleanOr(fields.hintsDone, false),
  };
}

function readVehicle(value: unknown): VehicleRecord {
  const { energy, condition, paint } = fieldsOf(value);
  const { engine, tires, body } = fieldsOf(condition);
  const share = (part: unknown) => numberOr(part, 1, 0, 1);
  return {
    energy: share(energy),
    condition: { engine: share(engine), tires: share(tires), body: share(body) },
    paint: typeof paint === 'string' && PAINT.test(paint) ? paint : '',
  };
}

/** Tiap field diperiksa sendiri, jadi satu yang rusak tidak menghapus yang lain. */
export function parseSave(raw: unknown): SaveV1 {
  const fields = fieldsOf(raw);
  const { x, y, yaw } = fieldsOf(fields.position);
  return {
    version: 1,
    vehicleId: typeof fields.vehicleId === 'string' ? fields.vehicleId : FIRST_VEHICLE,
    vehicles: mapFields(fields.vehicles, readVehicle),
    position: {
      x: numberOr(x, 0, -MAP_REACH_M, MAP_REACH_M),
      y: numberOr(y, 0, -MAP_REACH_M, MAP_REACH_M),
      yaw: numberOr(yaw, 0, -Math.PI * 1000, Math.PI * 1000),
    },
    landmarks: strings(fields.landmarks),
    bestSeconds: mapFields(fields.bestSeconds, (item) => numberOr(item, 0, 0, Number.MAX_SAFE_INTEGER)),
    unlocked: strings(fields.unlocked),
    settings: readSettings(fields.settings),
  };
}
