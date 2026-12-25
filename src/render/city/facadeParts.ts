import type { DecodedMesh } from '../../world/decodeChunk';
import { type FacadeKind, FLOOR_M } from '../../world/facades';
import { hash } from '../textures/noise';
import type { Frame, PartSheet } from './partSheet';
import { columnsOf, eachWall } from './walls';

export interface Sheets {
  /** Beton dan plester. */
  trim: PartSheet;
  /** Seng, besi, dan plastik. */
  metal: PartSheet;
  /** Hanya bidang bergambar. */
  sign: PartSheet;
}

/** Satu dinding yang menghadap jalan. Ukuran dalam meter. */
interface Front {
  frame: Frame;
  sheets: Sheets;
  length: number;
  height: number;
  floors: number;
  columns: number;
  tint: number;
  /** Benar kalau ada ruang untuk kanopi di depannya. */
  hasRoom: boolean;
  random: (salt: number) => number;
}

const WHITE = 29;
const STEEL = 31;
const AWNINGS = [15, 17, 10, 16] as const;
const ACCENTS = [15, 16, 17, 31, 29] as const;
/** Di atas lantai ini ornamen per lantai tidak terbaca dari jalan. */
const DETAILED_FLOORS = 11;
/** Di atas papan toko, yang menutupi bagian bawah lantai dua. */
const AC_ABOVE_FLOOR_M = 1.85;

const pick = <Item>(items: readonly Item[], random: number): Item =>
  items[Math.floor(random * items.length)]!;
const upperFloors = ({ floors }: Front) =>
  Array.from({ length: Math.min(floors, DETAILED_FLOORS) - 1 }, (_, i) => i + 1);

function cornice({ frame, sheets, length, height }: Front, rise: number, depth: number, tint = WHITE): void {
  sheets.trim.block(frame, { u: [0, length], v: [0, depth], z: [height - 0.1, height + rise] }, tint);
}

/** Pilar di batas kolom jendela, setiap `every` kolom. */
function piers(
  front: Front,
  every: number,
  size: { half: number; depth: number; z: [number, number] },
): void {
  const { frame, sheets, length, columns } = front;
  for (let n = 0; n <= columns; n += every) {
    const at = Math.min(length - size.half, Math.max(size.half, (n / columns) * length));
    const u = [at - size.half, at + size.half] as const;
    sheets.trim.block(frame, { u, v: [0, size.depth], z: size.z }, WHITE);
  }
}

function slab({ frame, sheets, length }: Front, z: number, depth: number, thick: number, tint: number): void {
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

/** Unit luar AC yang menempel di samping jendela. */
function airConditioners({ frame, sheets, length, columns, floors, random }: Front): void {
  const bay = length / Math.max(1, columns);
  for (let n = 0; n < Math.min(3, columns); n++) {
    if (floors < 2 || random(10 + n) > 0.55) continue;
    const at = (Math.floor(random(20 + n) * columns) + 0.5) * bay;
    const z = FLOOR_M * (1 + Math.floor(random(30 + n) * Math.min(3, floors - 1))) + AC_ABOVE_FLOOR_M;
    sheets.metal.block(frame, { u: [at - 0.4, at + 0.4], v: [0.04, 0.36], z: [z, z + 0.56] }, WHITE);
  }
}

const DECORATE: Record<FacadeKind, (front: Front) => void> = {
  house(front) {
    const { frame, sheets, length, hasRoom, random } = front;
    if (hasRoom && random(1) < 0.8)
      sheets.metal.awning(
        frame,
        [0.2, Math.max(1, length - 0.2)],
        1.25,
        2.45,
        2.85,
        pick([12, 13, 14, 10], random(2)),
      );
  },
  oldShop(front) {
    const { frame, sheets, length, height, hasRoom, random } = front;
    cornice(front, 0.35, 0.22);
    for (const u of [
      [0, 0.24],
      [length - 0.24, length],
    ] as const)
      sheets.trim.block(frame, { u, v: [0, 0.12], z: [-0.08, height] }, front.tint);
    if (hasRoom) sheets.metal.awning(frame, [0.1, length - 0.1], 1.35, 2.75, 3.15, pick(AWNINGS, random(1)));
    airConditioners(front);
  },
  newShop(front) {
    const { frame, sheets, length, height, hasRoom, random } = front;
    const accent = pick(ACCENTS, random(1));
    cornice(front, 0.7, 0.32, accent);
    for (const u of [
      [0, 0.3],
      [length - 0.3, length],
    ] as const)
      sheets.trim.block(frame, { u, v: [0, 0.32], z: [FLOOR_M, height] }, accent);
    if (hasRoom) slab(front, 3.3, 1.1, 0.22, accent);
    airConditioners(front);
  },
  colonial(front) {
    piers(front, 1, { half: 0.18, depth: 0.16, z: [-0.08, front.height] });
    slab(front, FLOOR_M + 0.12, 0.26, 0.24, WHITE);
    slab(front, front.height, 0.3, 0.3, WHITE);
    cornice(front, 0.28, 0.5);
  },
  artDeco(front) {
    const { frame, sheets, length, height, hasRoom } = front;
    piers(front, 2, { half: 0.16, depth: 0.26, z: [FLOOR_M, height + 0.6] });
    cornice(front, 0.3, 0.16);
    const half = Math.min(1.6, length * 0.2);
    const u = [length / 2 - half, length / 2 + half] as const;
    sheets.trim.block(frame, { u, v: [0, 0.4], z: [FLOOR_M, height + 1.5] }, front.tint);
    slab(front, 3.25, hasRoom ? 1 : 0.2, 0.2, WHITE);
  },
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
  warehouse(front) {
    const { frame, sheets, length, hasRoom, random } = front;
    cornice(front, 0.2, 0.25, STEEL);
    if (hasRoom) sheets.metal.awning(frame, [0.4, length - 0.4], 1.6, 3.7, 4.1, pick(AWNINGS, random(1)));
  },
};

/** Ornamen menonjol untuk semua dinding yang menghadap jalan. */
export function addFacadeParts(walls: DecodedMesh, sheets: Sheets): void {
  const { position, normal, tint } = walls;
  eachWall(walls, (first, { kind, side, seed }, { lengthM, heightM }) => {
    const columns = columnsOf(lengthM, kind);
    if ((side !== 'front' && side !== 'tight') || columns === 0) return;
    const [ax, ay] = [position[first * 3]!, position[first * 3 + 1]!];
    const [dx, dy] = [position[first * 3 + 3]! - ax, position[first * 3 + 4]! - ay];
    const size = Math.hypot(dx, dy) || 1;
    DECORATE[kind]({
      frame: {
        x: ax,
        y: ay,
        along: [dx / size, dy / size],
        out: [normal[first * 4]! / 127, normal[first * 4 + 1]! / 127],
      },
      sheets,
      length: size / 100,
      height: heightM,
      floors: Math.max(1, Math.round(heightM / FLOOR_M)),
      columns,
      tint: tint[first]!,
      hasRoom: side === 'front',
      random: (salt) => hash(seed, salt, 41),
    });
  });
}
