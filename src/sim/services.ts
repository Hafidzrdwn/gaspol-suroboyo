import type { VehicleState } from './types';

export type PlaceKind = 'fuel' | 'repair';
/** Isi di pompa, perbaikan di bengkel, derek, dan bensin eceran yang diantar. */
export type Service = 'pump' | 'repair' | 'tow' | 'roadside';

export const ROADSIDE_WAIT_S = 6;
/** Tangki yang hampir penuh tidak ditawari isi lagi. */
const WORTH_FILLING = 0.97;

/**
 * Bantuan untuk kendaraan yang sedang berhenti. Selama mesin mati atau tangki kosong,
 * hasilnya tidak pernah `null`, jadi pemain selalu punya jalan keluar.
 */
export function serviceFor(
  { energy, condition }: Pick<VehicleState, 'energy' | 'condition'>,
  place: PlaceKind | null,
): Service | null {
  const { engine, tires, body } = condition;
  if (place === 'repair' && Math.min(engine, tires, body) < 1) return 'repair';
  if (place === 'fuel' && energy < WORTH_FILLING) return 'pump';
  if (engine === 0) return 'tow';
  return energy === 0 ? 'roadside' : null;
}
