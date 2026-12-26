import type { FacadeKind } from '../../world/facades';
import { FLOOR_M } from '../../world/facades';
import type { Front } from './facadeParts';

type Span = readonly [from: number, to: number];

const WHITE = 29;
const DARK = 31;
const FLOOR = 25;
/** Seng, asbes, genteng metal, dan seng bercat, sebagai nomor palet. */
const SHEETS = [11, 10, 25, 14, 13, 13, 15] as const;
const CLOTHES = [15, 17, 27, 29, 16, 34, 8] as const;
/** Warna lis kayu di tepi teras. */
const FASCIAS = [15, 15, 29, 18, 36] as const;
const LEAN_TO = { deepM: 1.25, lowM: 2.3, highM: 2.72 } as const;
/** Kanopi pendek kalau dindingnya hampir menempel ke gang. */
const VISOR = { deepM: 0.5, lowM: 2.36, highM: 2.58 } as const;
const PORCH = { deepM: 1.55, lowM: 2.45, highM: 3.02, pillarM: 0.13, railM: 0.78 } as const;
const LINE = { zM: 2.1, stepM: 0.5 } as const;
const BIRD_CAGE_CHANCE = 0.2;
const LAUNDRY_CHANCE = 0.3;
const BALCONY_CHANCE = 0.35;

const pick = <Item>(items: readonly Item[], random: number): Item =>
  items[Math.floor(random * items.length)]!;

const evenly = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / Math.max(1, count - 1));

/** Baju di tali jemuran di bawah kanopi. */
function laundry({ frame, sheets, random }: Front, u: Span, v: number, z: number): void {
  sheets.metal.block(frame, { u, v: [v, v + 0.015], z: [z, z + 0.015] }, DARK, true);
  const count = Math.min(6, Math.floor((u[1] - u[0]) / LINE.stepM));
  for (let n = 0; n < count; n++) {
    if (random(60 + n) < 0.25) continue;
    const at = u[0] + (n + 0.5) * LINE.stepM;
    const [half, long] = [0.13 + 0.08 * random(70 + n), 0.35 + 0.35 * random(80 + n)];
    const cloth = { u: [at - half, at + half], v: [v, v + 0.03], z: [z - long, z] } as const;
    sheets.trim.block(frame, cloth, pick(CLOTHES, random(90 + n)), true);
  }
}

function birdCage({ frame, sheets, length, random }: Front, v: number): void {
  const at = length * (0.25 + 0.5 * random(31));
  sheets.metal.block(frame, { u: [at - 0.16, at + 0.16], v: [v - 0.16, v + 0.16], z: [1.8, 2.14] }, 14, true);
  sheets.metal.block(frame, { u: [at - 0.01, at + 0.01], v: [v, v + 0.02], z: [2.14, 2.42] }, DARK, true);
}

/** Balkon lantai dua dengan pagar besi, tempat menjemur. */
function balcony(front: Front): void {
  const { frame, sheets, length } = front;
  const u = [0.15, length - 0.15] as const;
  sheets.trim.block(frame, { u, v: [0, 0.95], z: [FLOOR_M - 0.14, FLOOR_M] }, WHITE);
  const top = FLOOR_M + 0.88;
  sheets.metal.block(frame, { u, v: [0.89, 0.93], z: [top, top + 0.05] }, DARK, true);
  for (const at of evenly(Math.ceil(length / 0.95), u[0] + 0.02, u[1] - 0.02))
    sheets.metal.block(
      frame,
      { u: [at - 0.015, at + 0.015], v: [0.9, 0.925], z: [FLOOR_M, top] },
      DARK,
      true,
    );
  if (front.random(6) < 0.6) laundry(front, u, 0.7, FLOOR_M + 1.5);
}

/** Teras rumah kampung: kanopi seng bertiang kurus, lantai semen, dan isinya. */
function terrace(front: Front): void {
  const { frame, sheets, length, random } = front;
  const u = [0.1, Math.max(1, length - 0.1)] as const;
  const { deepM, lowM, highM } = LEAN_TO;
  sheets.metal.awning(frame, u, deepM, lowM, highM, pick(SHEETS, random(2)));
  for (const at of [u[0] + 0.06, u[1] - 0.06])
    sheets.metal.block(
      frame,
      { u: [at - 0.025, at + 0.025], v: [deepM - 0.1, deepM - 0.05], z: [-0.08, lowM] },
      DARK,
      true,
    );
  sheets.trim.block(frame, { u, v: [0, deepM - 0.15], z: [-0.08, 0.08] }, FLOOR);
  if (random(3) < LAUNDRY_CHANCE) laundry(front, [u[0] + 0.2, u[1] - 0.2], deepM * 0.6, LINE.zM);
  if (random(4) < BIRD_CAGE_CHANCE) birdCage(front, deepM * 0.65);
}

function house(front: Front): void {
  const { frame, sheets, length, floors, hasRoom, random } = front;
  if (hasRoom && floors > 1 && random(5) < BALCONY_CHANCE) balcony(front);
  else if (hasRoom && random(1) < 0.86) terrace(front);
  else {
    const { deepM, lowM, highM } = VISOR;
    const tint = pick(SHEETS, random(2));
    sheets.metal.awning(frame, [0.15, Math.max(0.8, length - 0.15)], deepM, lowM, highM, tint);
  }
}

/** Rumah lama Peneleh: teras selebar rumah berpilar putih, lis kayu berwarna, dan pagar bilah di antaranya. */
function veranda(front: Front): void {
  const { frame, far, sheets, length, hasRoom, random } = front;
  if (!hasRoom) {
    house(front);
    return;
  }
  const { deepM, lowM, highM, pillarM, railM } = PORCH;
  const u = [-0.15, length + 0.15] as const;
  const fascia = pick(FASCIAS, random(1));
  far.metal.awning(frame, u, deepM, lowM, highM, random(2) < 0.7 ? 13 : 14);
  sheets.trim.block(
    frame,
    { u, v: [deepM - 0.02, deepM + 0.03], z: [lowM - 0.22, lowM + 0.02] },
    fascia,
    true,
  );
  sheets.trim.block(frame, { u: [0, length], v: [0, deepM], z: [-0.08, 0.16] }, 23);
  const pillars = evenly(Math.max(2, Math.round(length / 2.4) + 1), 0.2, length - 0.2);
  const line = [deepM - 0.36, deepM - 0.1] as const;
  for (const at of pillars) {
    const shaft = { u: [at - pillarM, at + pillarM], v: line, z: [0.16, lowM - 0.06] } as const;
    far.trim.block(frame, shaft, WHITE, true);
    const wide = pillarM + 0.05;
    const cap = [line[0] - 0.05, line[1] + 0.05] as const;
    for (const z of [
      [0.16, 0.42],
      [lowM - 0.26, lowM - 0.14],
    ] as const)
      sheets.trim.block(frame, { u: [at - wide, at + wide], v: cap, z }, WHITE, true);
  }
  const gate = Math.floor(random(3) * (pillars.length - 1));
  const middle = (line[0] + line[1]) / 2;
  for (const [i, from] of pillars.slice(0, -1).entries()) {
    if (i === gate) continue;
    const span = [from + pillarM, pillars[i + 1]! - pillarM] as const;
    const v = [middle - 0.02, middle + 0.02] as const;
    for (const z of [0.3, railM]) sheets.trim.block(frame, { u: span, v, z: [z, z + 0.05] }, fascia, true);
    for (const at of evenly(Math.ceil((span[1] - span[0]) / 0.32), span[0] + 0.06, span[1] - 0.06))
      sheets.trim.block(frame, { u: [at - 0.03, at + 0.03], v, z: [0.2, railM + 0.12] }, fascia, true);
  }
}

/** Deret rumah lama Panglima Sudirman: dinding rata di tepi trotoar, pilaster tebal, dan seng kecil di atas tiap jendela. */
function oldHouse({ frame, sheets, length, height, columns, tint }: Front): void {
  const bay = length / Math.max(1, columns);
  for (let n = 0; n < columns; n++) {
    const at = (n + 0.5) * bay;
    const u = [Math.max(0.1, at - 1.15), Math.min(length - 0.1, at + 1.15)] as const;
    sheets.metal.awning(frame, u, 0.55, 2.78, 2.96, 14);
  }
  for (const at of evenly(Math.max(2, Math.round(length / 9) + 1), 0.2, length - 0.2))
    sheets.trim.block(frame, { u: [at - 0.2, at + 0.2], v: [0, 0.16], z: [-0.08, height - 0.3] }, tint);
  sheets.trim.block(frame, { u: [0, length], v: [0, 0.1], z: [height - 0.34, height - 0.2] }, 14);
}

/** Masjid Jami Peneleh: tritisan lebar berplafon gelap dan lis putih di atas jendela lengkung. */
function mosque({ frame, far, length, height }: Front): void {
  const u = [-0.4, length + 0.4] as const;
  far.trim.block(frame, { u, v: [0, 1.15], z: [height - 0.2, height - 0.08] }, 35, true);
  far.trim.block(frame, { u, v: [1.15, 1.22], z: [height - 0.26, height - 0.02] }, 28, true);
  far.trim.block(frame, { u: [0, length], v: [0, 0.1], z: [height - 0.7, height - 0.56] }, WHITE);
}

export const HOME_FRONTS: Record<
  Extract<FacadeKind, 'house' | 'veranda' | 'mosque' | 'oldHouse'>,
  (front: Front) => void
> = {
  house,
  veranda,
  mosque,
  oldHouse,
};
