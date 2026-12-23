import type { GUI } from 'lil-gui';
import type { VehicleSpec } from '../sim/types';

type Branch = Record<string, unknown>;

const isBranch = (value: unknown): value is Branch => typeof value === 'object' && value !== null;

/** Rentang slider dari nilai awal: setengah sampai dua kali lipat. */
function addNumber(folder: GUI, target: Branch, key: string, value: number): void {
  const reach = Math.max(Math.abs(value), 0.1);
  const low = value < 0 ? value - reach : value / 2 - (value === 0 ? reach : 0);
  folder.add(target, key, low, value + reach, reach / 200);
}

function addBranch(folder: GUI, target: Branch): void {
  for (const [key, value] of Object.entries(target)) {
    if (typeof value === 'number') addNumber(folder, target, key, value);
    if (isBranch(value)) {
      const child = folder.addFolder(key).close();
      addBranch(child, value);
    }
  }
}

/** Semua angka spesifikasi, langsung berlaku saat digeser. */
export function addSpecControls(folder: GUI, spec: VehicleSpec): void {
  addBranch(folder, spec as unknown as Branch);
}

/** Hanya angka yang berubah, dengan jalur seperti `drive.final`. */
export function changedNumbers(original: unknown, tuned: unknown, path = ''): Record<string, number> {
  if (!isBranch(original) || !isBranch(tuned)) {
    return typeof tuned === 'number' && tuned !== original ? { [path]: Number(tuned.toPrecision(4)) } : {};
  }
  return Object.assign(
    {},
    ...Object.keys(original).map((key) =>
      changedNumbers(original[key], tuned[key], path ? `${path}.${key}` : key),
    ),
  );
}
