import { parseSave, type SaveV1 } from './saveSchema';

const KEY = 'gaspol:save';

/** Penyimpanan bisa ditolak browser, misalnya di mode privat. Permainan tetap jalan tanpa menyimpan. */
function attempt<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}

export const readSave = (): SaveV1 =>
  parseSave(attempt(() => JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown));

export const writeSave = (save: SaveV1) => attempt(() => localStorage.setItem(KEY, JSON.stringify(save)));

export const eraseSave = () => attempt(() => localStorage.removeItem(KEY));
