import type { ChainKind } from '../../world/facades';
import { type Cell, chipCell, logoCell, stripCell, totemCell } from '../../world/signArt';
import type { Front } from './facadeParts';
import { facingAlong, flipped } from './frames';
import type { Frame } from './partSheet';

const WHITE = 29;
const STEEL = 31;
const WOOD = 14;
const LOGO_ASPECT = 4;
const GLOW = { box: 62, panel: 26, neon: 95, lamp: 100, card: 8 } as const;
const PROMOS = ['promoOil', 'promoNoodle', 'promoTea'] as const;

const MINIMARTS = ['sae', 'pojok', 'cak'] as const;
const EATERIES = [
  { id: 'joss', tint: 18 },
  { id: 'wani', tint: 31 },
] as const;
const CAFES = ['senja', 'ndek', 'omah'] as const;

type Span = readonly [low: number, high: number];

/** Logo di tengah, sisanya lis dengan garis yang sama tinggi, jadi terbaca sebagai satu kotak lampu. */
function lightBox(front: Front, id: string, z: Span, depth: number, glow: number): void {
  const { frame, sheets, far, length } = front;
  const v = depth + 0.012;
  const width = Math.min(length, (z[1] - z[0]) * LOGO_ASPECT);
  const [from, to] = [(length - width) / 2, (length + width) / 2];
  const strip = stripCell(`${id}Strip`);
  far.sign.picture(frame, { u: [from, to], v, z }, logoCell(id), { glow });
  if (from > 0.05) {
    far.sign.picture(frame, { u: [0, from], v, z }, strip, { glow });
    far.sign.picture(frame, { u: [to, length], v, z }, strip, { glow });
  }
  sheets.metal.block(frame, { u: [0, length], v: [0, depth], z }, WHITE, true);
}

/** Papan kecil yang menjorok, terbaca dari kedua arah jalan. */
function blade({ sheets }: Front, at: Frame, [from, to]: Span, z: Span, cell: Cell, glow: number): void {
  sheets.metal.block(at, { u: [from, to], v: [-0.06, 0.06], z }, WHITE, true);
  sheets.sign.picture(at, { u: [from, to], v: 0.07, z }, cell, { glow });
  sheets.sign.picture(flipped(at), { u: [-to, -from], v: 0.07, z }, cell, { glow });
}

const spread = (length: number, everyM: number) => {
  const count = Math.max(1, Math.floor(length / everyM));
  return Array.from({ length: count }, (_, n) => ((n + 0.5) * length) / count);
};

/** Kotak lampu sepanjang muka, kanopi tipis, kartu harga, dan pintu lipat yang terlipat di ujung. */
function minimart(front: Front): void {
  const { frame, sheets, length, hasRoom, random, seed } = front;
  lightBox(front, MINIMARTS[seed % MINIMARTS.length]!, [3, 4.25], 0.5, GLOW.box);
  const reach = hasRoom ? 1.7 : 0.6;
  sheets.metal.block(frame, { u: [0, length], v: [0, reach], z: [2.86, 2.95] }, STEEL, true);
  for (const at of [0.22, length - 0.22])
    sheets.metal.block(frame, { u: [at - 0.2, at + 0.2], v: [0, 0.24], z: [-0.08, 2.86] }, 10);
  if (!hasRoom) return;
  for (const [n, at] of spread(length - 1, 1.5).entries()) {
    if (random(60 + n) > 0.7) continue;
    const card = chipCell(PROMOS[Math.floor(random(80 + n) * PROMOS.length)]!);
    const u: Span = [at + 0.12, at + 0.88];
    sheets.sign.picture(frame, { u, v: 1.5, z: [2.12, 2.84] }, card, { glow: GLOW.card });
  }
}

/** Kotak berpanel polos menutup lantai atas, huruf besar, menara papan di satu ujung. */
function fastfood(front: Front): void {
  const { frame, sheets, far, length, height, seed } = front;
  const { id, tint } = EATERIES[seed % EATERIES.length]!;
  const top = Math.max(height, 4.4) + 0.9;
  const face: Span = [3.05, top];
  const panel = stripCell(`${id}Strip`);
  far.trim.block(frame, { u: [0, length], v: [0, 0.3], z: face }, tint, true);
  for (const at of spread(length, 1.6)) {
    const half = length / Math.max(1, Math.floor(length / 1.6)) / 2;
    far.sign.picture(frame, { u: [at - half, at + half], v: 0.31, z: face }, panel, { glow: GLOW.panel });
  }
  if (length < 5) return;
  const hasTower = length > 8.5;
  const room = length - (hasTower ? 2.6 : 0.4);
  const tall = top - face[0] - 0.5;
  const wordM = Math.min(room, 6.4, tall * (tall > 3 ? 1.6 : 3.4));
  const middle = (hasTower ? 2.4 : 0.2) + room / 2;
  const low = face[0] + 0.35;
  const word: Span = [middle - wordM / 2, middle + wordM / 2];
  const wordZ: Span = [low, low + wordM / LOGO_ASPECT];
  far.sign.picture(frame, { u: word, v: 0.33, z: wordZ }, logoCell(id), { glow: GLOW.panel });
  const markM = Math.min(2.4, top - wordZ[1] - 0.4);
  if (markM > 1)
    far.sign.picture(
      frame,
      { u: [middle - markM / 2, middle + markM / 2], v: 0.35, z: [wordZ[1] + 0.15, wordZ[1] + 0.15 + markM] },
      chipCell(`${id}Mark`),
      { glow: GLOW.box },
    );
  sheets.trim.block(frame, { u: [0, length], v: [0, 1.1], z: [2.8, 3.02] }, WHITE, true);
  if (!hasTower) return;
  far.trim.block(frame, { u: [0.2, 2.2], v: [0, 0.42], z: [-0.08, top + 1.6] }, tint, true);
  const sign: Span = [top + 1.5 - 3.6, top + 1.5];
  far.sign.picture(frame, { u: [0.3, 2.1], v: 0.44, z: sign }, totemCell(id), { glow: GLOW.box });
}

/** Lis gelap bertulisan neon, kanopi bilah kayu, dan deretan bohlam. */
function cafe(front: Front): void {
  const { frame, sheets, length, hasRoom, seed } = front;
  lightBox(front, CAFES[seed % CAFES.length]!, [2.95, 3.95], 0.22, GLOW.neon);
  if (!hasRoom) return;
  for (const v of [0.35, 0.65, 0.95, 1.25])
    sheets.metal.block(frame, { u: [0, length], v: [v, v + 0.12], z: [2.78, 2.86] }, WOOD, true);
  for (const at of spread(length, 0.9)) {
    const u: Span = [at - 0.055, at + 0.055];
    sheets.metal.block(frame, { u: [at - 0.01, at + 0.01], v: [1.1, 1.12], z: [2.52, 2.8] }, STEEL, true);
    sheets.sign.picture(frame, { u, v: 1.12, z: [2.4, 2.52] }, chipCell('lamp'), { glow: GLOW.lamp });
  }
  if (length < 5) return;
  const side = flipped(facingAlong(frame));
  blade(front, side, [0.35, 1.05], [4.05, 4.75], chipCell('cafeMark'), GLOW.box);
}

export const CHAIN_FRONTS: Record<ChainKind, (front: Front) => void> = { minimart, fastfood, cafe };
