import { FLOOR_M } from '../../world/facades';
import type { Front } from './facadeParts';
import type { TowerKind } from './towerLooks';

const WHITE = 29;
const STEEL = 31;
const OCHRE = 16;
/** Panel gelap Plasa Kalimas hanya bernat, tanpa pita kuning. */
const SLATE = 35;
/** Di atas lantai ini ornamen per lantai tidak terbaca dari jalan. */
const DETAILED_FLOORS = 11;
/** Balkon Wisma Intiland: makin ke atas makin menjorok, lalu mundur lagi tiap empat lantai. */
const TERRACE = { moduleM: 9, tiers: 4, leastM: 0.9, stepM: 0.55, parapetM: 1.15 } as const;
/** Inti gedung bergaris tegak di tengah muka kaca. */
const CORE = { minFrontM: 14, share: 0.16, depthM: 0.5, ribs: 5 } as const;

const upperFloors = ({ floors }: Front, most = DETAILED_FLOORS) =>
  Array.from({ length: Math.min(floors, most) - 1 }, (_, i) => i + 1);

export function cornice(
  { frame, sheets, length, height }: Front,
  rise: number,
  depth: number,
  tint = WHITE,
): void {
  sheets.trim.block(frame, { u: [0, length], v: [0, depth], z: [height - 0.1, height + rise] }, tint);
}

export function slab(
  { frame, sheets, length }: Front,
  z: number,
  depth: number,
  thick: number,
  tint: number,
): void {
  sheets.trim.block(frame, { u: [0, length], v: [0, depth], z: [z - thick, z] }, tint);
}

function entrance({ frame, sheets, length, hasRoom }: Front, tint: number): void {
  if (!hasRoom || length < 7) return;
  const half = Math.min(3, length * 0.3);
  const u = [length / 2 - half, length / 2 + half] as const;
  sheets.trim.block(frame, { u, v: [0, 1.7], z: [3.2, 3.5] }, tint);
  for (const at of [u[0] + 0.15, u[1] - 0.15])
    sheets.metal.block(frame, { u: [at - 0.06, at + 0.06], v: [1.45, 1.57], z: [-0.08, 3.2] }, STEEL, true);
}

function core({ frame, sheets, far, length, height, tint }: Front): void {
  if (length < CORE.minFrontM) return;
  const half = (length * CORE.share) / 2;
  const from = length / 2 - half;
  const z = [2 * FLOOR_M, height + 1.6] as const;
  far.trim.block(frame, { u: [from, from + 2 * half], v: [0, CORE.depthM], z }, tint);
  for (let n = 0; n < CORE.ribs; n++) {
    const at = from + ((n + 0.5) / CORE.ribs) * 2 * half;
    sheets.trim.block(frame, { u: [at - 0.12, at + 0.12], v: [CORE.depthM, CORE.depthM + 0.25], z }, tint);
  }
}

/** Balkon berdinding tebal yang bertingkat, tiap petaknya bergeser satu irama dari sebelahnya. */
function terraces(front: Front): void {
  const { frame, far, length, tint } = front;
  const modules = Math.max(1, Math.round(length / TERRACE.moduleM));
  const width = length / modules;
  for (const floor of upperFloors(front, front.floors + 1))
    for (let n = 0; n < modules; n++) {
      const depth = TERRACE.leastM + ((floor + 2 * n) % TERRACE.tiers) * TERRACE.stepM;
      const u = [n * width + 0.15, (n + 1) * width - 0.15] as const;
      const z = floor * FLOOR_M;
      far.trim.block(frame, { u, v: [0, depth - 0.3], z: [z - 0.2, z] }, tint);
      far.trim.block(frame, { u, v: [depth - 0.55, depth - 0.2], z: [z - 0.4, z + 0.25] }, tint);
      far.trim.block(frame, { u, v: [depth - 0.25, depth], z: [z + 0.1, z + TERRACE.parapetM] }, tint, true);
    }
}

/** Muka gedung bertingkat: kantor, hotel, menara kaca, dan mal. */
export const TOWER_FRONTS: Record<TowerKind, (front: Front) => void> = {
  office(front) {
    for (const floor of upperFloors(front)) slab(front, floor * FLOOR_M + 0.1, 0.45, 0.28, front.tint);
    cornice(front, 0.9, 0.2, front.tint);
    entrance(front, WHITE);
  },
  glassTower(front) {
    const { frame, sheets, length, height } = front;
    for (const u of [
      [0, 0.5],
      [length - 0.5, length],
    ] as const)
      sheets.trim.block(frame, { u, v: [0, 0.35], z: [-0.08, height] }, front.tint);
    cornice(front, 1.4, 0.35, front.tint);
    entrance(front, STEEL);
  },
  hotel(front) {
    const { frame, sheets, length } = front;
    for (const floor of upperFloors(front)) {
      const z = floor * FLOOR_M;
      const u = [0.35, length - 0.35] as const;
      sheets.trim.block(frame, { u, v: [0, 0.95], z: [z - 0.12, z + 0.06] }, front.tint);
      sheets.metal.block(frame, { u, v: [0.88, 0.94], z: [z + 0.06, z + 1] }, STEEL, true);
    }
    cornice(front, 0.8, 0.3);
    entrance(front, WHITE);
  },
  banded(front) {
    for (const floor of upperFloors(front)) slab(front, floor * FLOOR_M + 0.5, 0.14, 0.22, front.tint);
    core(front);
    cornice(front, 1.2, 0.3, front.tint);
    entrance(front, STEEL);
  },
  mall(front) {
    const { frame, far, length, height, hasRoom, tint } = front;
    const band = tint === SLATE ? STEEL : OCHRE;
    for (const floor of upperFloors(front)) {
      const z = floor * FLOOR_M + 1.5;
      far.trim.block(frame, { u: [0, length], v: [0, 0.08], z: [z, z + 0.42] }, band);
    }
    far.trim.block(frame, { u: [0, length], v: [0, 0.35], z: [height - 0.1, height + 1] }, tint);
    if (hasRoom) slab(front, 3.5, 2.2, 0.35, WHITE);
  },
  /** Sirip beton tegak di tiap kolom, disela pelat lantai: gedung kantor pemerintah tahun 1970-an. */
  finned(front) {
    const { frame, sheets, far, length, height, columns, tint } = front;
    for (const floor of upperFloors(front)) slab(front, floor * FLOOR_M + 0.62, 0.5, 0.78, tint);
    for (let n = 0; n <= columns; n++) {
      const at = Math.min(length - 0.12, Math.max(0.12, (n / columns) * length));
      const u = [at - 0.12, at + 0.12] as const;
      sheets.trim.block(frame, { u, v: [0, 0.62], z: [FLOOR_M, height] }, tint);
    }
    far.trim.block(frame, { u: [0, length], v: [0, 1.1], z: [height - 0.5, height + 1.1] }, tint);
    entrance(front, tint);
  },
  slabHotel(front) {
    const { frame, far, length, height, tint } = front;
    for (const u of [
      [0, 0.7],
      [length - 0.7, length],
    ] as const)
      far.trim.block(frame, { u, v: [0, 0.3], z: [-0.08, height + 0.4] }, tint);
    far.trim.block(frame, { u: [0.7, length - 0.7], v: [0, 0.2], z: [height - 1.5, height + 0.2] }, SLATE);
    entrance(front, WHITE);
  },
  terrace(front) {
    terraces(front);
    cornice(front, 1.2, 0.3, front.tint);
  },
};
