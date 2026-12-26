import { type FacadeKind, FLOOR_M, unpackStyle } from '../../world/facades';
import { DECK_FIELDS } from '../../world/mapFormat';
import { boardArt, cellOf } from '../../world/signArt';
import { hash } from '../textures/noise';
import { moved, wrap } from './frames';
import type { Frame, Sheets } from './partSheet';

/** Atap datar tempat benda berdiri, dalam meter. */
interface Deck {
  frame: Frame;
  z: number;
  radius: number;
  tint: number;
  kind: FacadeKind;
  random: (salt: number) => number;
}

const STEEL = 31;
const WHITE = 29;
const TANKS = [30, 30, 10, 31] as const;
const RED = 17;
const MAST = { footM: 1.1, pieces: 7, chance: 0.4 } as const;
/** Garis lampu di tepi mahkota, menyala malam hari. */
const CROWN_LIGHT = {
  chance: 0.55,
  tallM: 0.28,
  glow: 95,
  colors: ['ledGold', 'ledSky', 'ledRose'],
} as const;
const TALL_FROM_M = 8 * FLOOR_M;

/** Tandon air di atas menara besi pendek. */
function tank({ metal }: Sheets, frame: Frame, z: number, tint: number, standM: number): void {
  for (const [u, v] of [
    [-0.45, -0.45],
    [0.45, -0.45],
    [0.45, 0.45],
    [-0.45, 0.45],
  ] as const) {
    const leg = { u: [u - 0.04, u + 0.04], v: [v - 0.04, v + 0.04], z: [z, z + standM] } as const;
    metal.block(frame, leg, STEEL, true);
  }
  metal.block(frame, { u: [-0.6, 0.6], v: [-0.6, 0.6], z: [z + standM, z + standM + 0.06] }, STEEL, true);
  metal.drum(frame, 0.55, [z + standM + 0.06, z + standM + 1.3], tint);
}

/** Antena televisi bersirip. */
function antenna({ metal }: Sheets, frame: Frame, z: number): void {
  metal.block(frame, { u: [-0.025, 0.025], v: [-0.025, 0.025], z: [z, z + 3.4] }, STEEL, true);
  metal.block(frame, { u: [-0.9, 0.9], v: [-0.02, 0.02], z: [z + 3.1, z + 3.14] }, STEEL, true);
  for (const u of [-0.8, -0.3, 0.2, 0.7])
    metal.block(frame, { u: [u - 0.015, u + 0.015], v: [-0.4, 0.4], z: [z + 3.14, z + 3.17] }, STEEL, true);
}

function smallRoof(sheets: Sheets, { frame, z, radius, random }: Deck): void {
  const away = Math.min(radius - 0.7, 1.6);
  if (random(1) < 0.7)
    tank(sheets, moved(frame, away, 0), z, TANKS[Math.floor(random(2) * 4)]!, 0.6 + 1.6 * random(3));
  if (random(4) < 0.4) antenna(sheets, moved(frame, -away, away * 0.4), z);
}

/** Rumah tangga dan deretan mesin AC di atap gedung besar. */
function wideRoof({ trim, metal }: Sheets, { frame, z, radius, tint, random }: Deck): void {
  const half = Math.min(4, radius * 0.45);
  const u = [-half, half * 0.6] as const;
  trim.block(frame, { u, v: [-half * 0.6, half * 0.6], z: [z, z + 2.9] }, tint, true);
  const units = Math.min(4, Math.floor(radius / 1.5));
  for (let n = 0; n < units; n++) {
    const spot = moved(frame, half * 0.6 + 1.2, (n - (units - 1) / 2) * 1.7);
    metal.block(spot, { u: [-0.6, 0.6], v: [-0.6, 0.6], z: [z, z + 1 + 0.5 * random(5 + n)] }, WHITE, true);
  }
}

/** Menara antena berangka, belang merah putih seperti di samping Bumi Mandiri. */
function latticeMast({ metal }: Sheets, frame: Frame, z: number, heightM: number): void {
  const widthAt = (share: number) => MAST.footM * (1 - 0.72 * share);
  for (let n = 0; n < MAST.pieces; n++) {
    const tint = n % 2 === 0 ? RED : WHITE;
    const half = widthAt(n / MAST.pieces);
    const [low, high] = [n, n + 1].map((step) => z + (step / MAST.pieces) * heightM) as [number, number];
    for (const [u, v] of [
      [-half, -half],
      [half, -half],
      [half, half],
      [-half, half],
    ] as const)
      metal.block(frame, { u: [u - 0.06, u + 0.06], v: [v - 0.06, v + 0.06], z: [low, high] }, tint, true);
    for (const at of [low, (low + high) / 2]) {
      metal.block(frame, { u: [-half, half], v: [-half, -half + 0.06], z: [at, at + 0.07] }, tint, true);
      metal.block(frame, { u: [-half, half], v: [half - 0.06, half], z: [at, at + 0.07] }, tint, true);
    }
  }
  metal.block(frame, { u: [-0.05, 0.05], v: [-0.05, 0.05], z: [z + heightM, z + heightM + 3] }, RED, true);
  metal.drum(
    moved(frame, widthAt(0.7) + 0.3, 0),
    0.55,
    [z + heightM * 0.68, z + heightM * 0.68 + 0.5],
    WHITE,
  );
}

/** Mahkota menara: bertingkat mengecil, kadang berlampu garis atau bertiang. */
function crown(sheets: Sheets, { frame, z, radius, tint, kind, random }: Deck): void {
  const { trim, metal, sign } = sheets;
  let [half, low] = [radius * 0.72, z];
  const steps = 1 + Math.floor(random(1) * 3);
  for (let n = 0; n < steps; n++) {
    const high = low + 2.6 + 2.4 * random(2 + n);
    trim.block(
      frame,
      { u: [-half, half], v: [-half, half], z: [low, high] },
      n % 2 === 0 ? tint : WHITE,
      true,
    );
    if (n === 0 && random(11) < CROWN_LIGHT.chance) {
      const color = CROWN_LIGHT.colors[Math.floor(random(12) * CROWN_LIGHT.colors.length)]!;
      const edge = [-half - 0.02, half + 0.02] as const;
      const z = [high - CROWN_LIGHT.tallM, high] as const;
      wrap(sign, frame, { u: edge, v: edge, z }, cellOf(boardArt(color)), { glow: CROWN_LIGHT.glow });
    }
    [half, low] = [half * 0.68, high];
  }
  if (kind !== 'hotel' && random(10) < MAST.chance) latticeMast(sheets, frame, low, 11 + 7 * random(9));
  else if (kind === 'glassTower' || random(8) < 0.4)
    metal.block(
      frame,
      { u: [-0.12, 0.12], v: [-0.12, 0.12], z: [low, low + 6 + 6 * random(9)] },
      STEEL,
      true,
    );
}

const WIDE: ReadonlySet<FacadeKind> = new Set([
  'office',
  'hotel',
  'slabHotel',
  'glassTower',
  'banded',
  'mall',
  'terrace',
  'warehouse',
  'minimart',
  'fastfood',
]);

/** Puncaknya rata walaupun tinggi. */
const FLAT_TOPPED: ReadonlySet<FacadeKind> = new Set(['mall', 'terrace', 'slabHotel']);

/** Benda di semua atap datar satu chunk. */
export function addRoofParts(decks: Int16Array, sheets: Sheets, farSheets: Sheets): void {
  for (let i = 0; i < decks.length; i += DECK_FIELDS) {
    const [x, y, z, radius, yaw, style, tint] = decks.subarray(i, i + DECK_FIELDS) as unknown as number[];
    // Ciri disimpan 16 bit bertanda, jadi dibaca lagi tanpa tanda.
    const { kind, seed } = unpackStyle(style! & 0xffff);
    const [c, s] = [Math.cos(yaw! / 100), Math.sin(yaw! / 100)];
    const deck: Deck = {
      frame: { x: x!, y: y!, along: [c, s], out: [s, -c] },
      z: z! / 100,
      radius: radius! / 100,
      tint: tint!,
      kind,
      random: (salt) => hash(seed, salt, 42),
    };
    if (deck.z >= TALL_FROM_M && !FLAT_TOPPED.has(kind)) crown(farSheets, deck);
    else if (WIDE.has(kind) && deck.radius > 3) wideRoof(sheets, deck);
    else smallRoof(sheets, deck);
  }
}
