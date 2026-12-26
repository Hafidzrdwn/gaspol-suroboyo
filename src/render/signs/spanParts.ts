import { artOf, boardArt, cellOf } from '../../world/signArt';
import { flipped } from '../city/frames';
import type { PartSheet } from '../city/partSheet';
import { hangLeds } from './ledParts';
import type { Hung } from './signParts';

const GROUND_M = -0.08;
const CREAM = 5;
const GOLD = 16;
const DARK = 31;
/** Warna badan gapura: hijau toska seperti di Peneleh, merah, putih, dan hijau tua. */
const GATE_PAINTS = [15, 15, 17, 29, 18] as const;
const GATE = { pillarM: 0.3, beamM: 3.55, topM: 4.1, textGlow: 20 } as const;

type Span = readonly [from: number, to: number];

/** Gapura gang: dua pilar berkaki, balok melengkung di sudutnya, atap datar, dan puncak bertingkat. */
export function hangGate({ sign, frame, far, near }: Hung): void {
  const half = sign.width / 2;
  const { pillarM, beamM, topM } = GATE;
  const paint = GATE_PAINTS[(sign.art - artOf('gate', 0)) % GATE_PAINTS.length]!;
  const block = (u: Span, reach: number, z: Span, tint: number, sheet = far.trim) =>
    sheet.block(frame, { u, v: [-reach, reach], z }, tint, true);
  for (const at of [-half, half]) {
    block([at - pillarM, at + pillarM], pillarM, [GROUND_M, topM], paint);
    block([at - pillarM - 0.08, at + pillarM + 0.08], pillarM + 0.08, [GROUND_M, 0.55], CREAM);
    block([at - pillarM - 0.06, at + pillarM + 0.06], pillarM + 0.06, [2.95, 3.12], CREAM, near.trim);
    const inward = at < 0 ? 1 : -1;
    for (const [reach, low] of [
      [0.75, 3.36],
      [0.45, 3.14],
    ] as const) {
      const end = at + inward * (pillarM + reach);
      block([Math.min(at, end), Math.max(at, end)], 0.2, [low, beamM], CREAM);
    }
  }
  block([-half, half], 0.24, [beamM, topM], paint);
  block([-half - 0.6, half + 0.6], 0.5, [topM, topM + 0.13], CREAM);
  const text = Math.min(half, 1.7);
  block([-text - 0.12, text + 0.12], 0.26, [topM + 0.13, topM + 0.13 + text / 2 + 0.12], paint);
  block([-text - 0.3, text + 0.3], 0.38, [topM + text / 2 + 0.25, topM + text / 2 + 0.36], CREAM);
  const crown = topM + text / 2 + 0.36;
  block([-text * 0.45, text * 0.45], 0.22, [crown, crown + 0.36], paint);
  far.metal.drum(frame, 0.1, [crown + 0.36, crown + 0.75], GOLD, 6);
  const z = [topM + 0.19, topM + 0.19 + text / 2] as const;
  const face = { u: [-text, text] as const, v: 0.28, z };
  far.sign.picture(frame, face, cellOf(sign.art), { glow: GATE.textGlow });
  far.sign.picture(flipped(frame), face, cellOf(sign.art), { glow: GATE.textGlow });
}

/** Tinggi kawat di bagian `share` rentang, melengkung turun sejauh `sag` di tengah. */
const hangAt = (share: number, high: number, sag: number) => high - 4 * sag * share * (1 - share);

function strand(
  sheet: PartSheet,
  { sign, frame }: Pick<Hung, 'sign' | 'frame'>,
  high: number,
  pieces: number,
  thick: number,
): void {
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [i / pieces, (i + 1) / pieces].map(
      (share): Span => [(share - 0.5) * sign.width, hangAt(share, high, sign.height)],
    ) as [Span, Span];
    sheet.wire(frame, a, b, thick, DARK);
  }
}

/** Kabel listrik dan telepon di antara dua tiang, makin bawah makin tebal bundelannya. */
export function hangCable({ sign, frame, near }: Hung): void {
  for (const [drop, thick] of [
    [0, 0.025],
    [0.62, 0.03],
    [1.2, 0.07],
  ] as const)
    strand(near.metal, { sign, frame }, sign.z - drop, 6, thick);
}

const PENNANT = { everyM: 0.36, dropM: 0.27, red: 17, white: 29 } as const;

/** Bendera segitiga merah putih berselang-seling pada tali yang melintang di gang. */
export function hangBunting({ sign, frame, near }: Hung): void {
  strand(near.metal, { sign, frame }, sign.z, 4, 0.015);
  const count = Math.floor(sign.width / PENNANT.everyM);
  for (let i = 0; i < count; i++) {
    const share = (i + 0.5) / count;
    const at = (share - 0.5) * sign.width;
    const z = hangAt(share, sign.z, sign.height);
    const half = PENNANT.everyM * 0.42;
    const tip = [at, 0, z - PENNANT.dropM];
    const corners = [tip, [at + half, 0, z], [at - half, 0, z], tip];
    near.trim.cloth(frame, corners, i % 2 ? PENNANT.white : PENNANT.red);
  }
}

const BULB_EVERY_M = 0.9;
const BULB_M = 0.045;
const BULB_GLOW = 210;

/** Isi `art` untuk lampu hias. Yang kosong hanya deretan bohlam. */
const LIGHT_MOTIFS = ['bouquet', undefined, 'braid', undefined] as const;

/** Lampu hias yang melintang di atas jalan. */
export function hangLights({ sign, frame, near, far }: Hung): void {
  const motif = LIGHT_MOTIFS[sign.art];
  if (motif) hangLeds(far.sign, frame, motif, sign.z - sign.height);
  strand(near.metal, { sign, frame }, sign.z, 8, 0.02);
  for (const at of [-sign.width / 2, sign.width / 2]) {
    const u = [at - 0.05, at + 0.05] as const;
    near.metal.block(frame, { u, v: [-0.05, 0.05], z: [GROUND_M, sign.z + 0.1] }, DARK, true);
  }
  const count = Math.floor(sign.width / BULB_EVERY_M);
  for (let i = 1; i < count; i++) {
    const share = i / count;
    const at = (share - 0.5) * sign.width;
    const z = hangAt(share, sign.z, sign.height);
    for (const side of [frame, flipped(frame)]) {
      const u = side === frame ? at : -at;
      const box = { u: [u - BULB_M, u + BULB_M], v: 0.01, z: [z - 0.13, z - 0.01] } as const;
      near.sign.picture(side, box, cellOf(boardArt('bulb')), { glow: BULB_GLOW });
    }
  }
}
