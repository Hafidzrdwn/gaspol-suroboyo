import { signal } from '@preact/signals';
import type { Settings, VehicleRecord } from '../platform/saveSchema';
import { eraseSave, readSave, writeSave } from '../platform/storage';
import type { VehicleClass } from '../sim/types';
import type { Drive } from './drive';
import { worldClock } from './worldClock';

const SAVE_EVERY_MS = 5000;
const save = readSave();
let isErased = false;

export const settings = signal<Settings>(save.settings);
worldClock.choice = save.settings.time;

function store(): void {
  if (!isErased) writeSave(save);
}

export function changeSettings(patch: Partial<Settings>): void {
  save.settings = { ...save.settings, ...patch };
  if (patch.time) {
    worldClock.fixed = null;
    worldClock.choice = patch.time;
  }
  settings.value = save.settings;
  store();
}

export function rememberCamera(cls: VehicleClass, mode: Settings['camera'][VehicleClass]): void {
  const { camera } = save.settings;
  if (camera[cls] !== mode) changeSettings({ camera: { ...camera, [cls]: mode } });
}

/** Bensin dan kondisi terakhir satu kendaraan. */
export const savedVehicle = (id: string): VehicleRecord | undefined => save.vehicles[id];

/** Perjalanan terakhir, atau `null` untuk pemain baru. */
export function lastDrive(): {
  vehicleId: string;
  record: VehicleRecord;
  position: typeof save.position;
} | null {
  const record = save.vehicles[save.vehicleId];
  return record ? { vehicleId: save.vehicleId, record, position: save.position } : null;
}

export function eraseAll(): void {
  isErased = true;
  eraseSave();
}

/** Menyimpan posisi dan kendaraan berkala, saat jeda, dan saat halaman disembunyikan. */
export function startAutosave(drive: Drive): () => void {
  const record = () => {
    if (!drive.hasDriven) return;
    const { state, spec } = drive.session;
    const { energy, condition, x, y, yaw } = state;
    save.vehicleId = spec.id;
    save.vehicles[spec.id] = { energy, condition: { ...condition }, paint: drive.vehicle.paint };
    save.position = { x, y, yaw };
    store();
  };
  const timer = setInterval(() => {
    if (drive.phase === 'drive') record();
  }, SAVE_EVERY_MS);
  const onHide = () => {
    if (document.hidden) record();
  };
  document.addEventListener('visibilitychange', onHide);
  addEventListener('pagehide', record);
  drive.onPause = record;
  return () => {
    record();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onHide);
    removeEventListener('pagehide', record);
  };
}
