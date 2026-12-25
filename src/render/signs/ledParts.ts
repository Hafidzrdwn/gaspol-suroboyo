import { type BoardPart, boardArt, cellOf } from '../../world/signArt';
import type { Frame, PartSheet } from '../city/partSheet';

type Point = readonly [u: number, z: number];

/** Satu pipa lampu menyala, lewat titik-titiknya. */
interface Tube {
  part: BoardPart;
  points: readonly Point[];
}

const TUBE_M = 0.07;
const TUBE_GLOW = 160;
const TURN = 2 * Math.PI;

const curve = (part: BoardPart, pieces: number, at: (share: number) => Point): Tube => ({
  part,
  points: Array.from({ length: pieces + 1 }, (_, i) => at(i / pieces)),
});

/** Bunga berkelopak runcing dengan lingkaran di tengahnya. */
function flower([u, z]: Point, radius: number, petals: number, part: BoardPart, heart: BoardPart): Tube[] {
  const around = (angle: number, r: number): Point => [u + Math.cos(angle) * r, z + Math.sin(angle) * r];
  return [
    ...Array.from({ length: petals }, (_, n) =>
      curve(part, 6, (share) => {
        const angle = ((n + 0.25 + (share - 0.5) * 0.85) / petals) * TURN;
        return around(angle, radius * (0.24 + 0.76 * Math.sin(Math.PI * share)));
      }),
    ),
    curve(heart, 8, (share) => around(share * TURN, radius * 0.24)),
  ];
}

/** Sulur yang menggulung ke dalam. `side` 1 ke kanan, -1 ke kiri. */
const scroll = ([u, z]: Point, radius: number, side: 1 | -1, lift: 1 | -1, part: BoardPart): Tube =>
  curve(part, 14, (share) => {
    const [angle, r] = [Math.PI - share * 1.6 * TURN, radius * (1 - 0.82 * share)];
    return [u + side * Math.cos(angle) * r, z + lift * Math.sin(angle) * r];
  });

const bouquet: readonly Tube[] = [
  ...flower([0, 0.25], 1.15, 6, 'ledRose', 'ledGold'),
  ...([1, -1] as const).flatMap((side) => [
    scroll([side * 1.95, 0.2], 0.8, side, 1, 'ledGold'),
    scroll([side * 3.1, -0.15], 0.55, side, -1, 'ledViolet'),
    ...flower([side * 4.3, 0.1], 0.62, 5, 'ledSky', 'ledMint'),
  ]),
];

/** Dua gelombang yang saling melilit, dengan bunga kecil di tengah. */
const braid: readonly Tube[] = [
  ...([1, -1] as const).map((side) =>
    curve(side === 1 ? 'ledRose' : 'ledViolet', 36, (share) => [
      (share - 0.5) * 10.4,
      side * 0.42 * Math.sin(share * 5 * TURN),
    ]),
  ),
  ...flower([0, -0.1], 0.8, 4, 'ledRose', 'ledViolet'),
];

export const LED_MOTIFS = { bouquet, braid } as const;

/** Sudut pita selebar pipa, sama tebal ke mana pun arahnya. */
function tubeCorners([u0, z0]: Point, [u1, z1]: Point, high: number): number[][] {
  const half = TUBE_M / 2 / (Math.hypot(u1 - u0, z1 - z0) || 1);
  const [nu, nz] = [-(z1 - z0) * half, (u1 - u0) * half];
  return [
    [u0 - nu, 0, high + z0 - nz],
    [u1 - nu, 0, high + z1 - nz],
    [u1 + nu, 0, high + z1 + nz],
    [u0 + nu, 0, high + z0 + nz],
  ];
}

/** Hiasan LED di tengah bentang kawat, terbaca dari kedua arah. */
export function hangLeds(sheet: PartSheet, frame: Frame, motif: keyof typeof LED_MOTIFS, high: number): void {
  for (const { part, points } of LED_MOTIFS[motif])
    for (let i = 1; i < points.length; i++)
      sheet.glowing(frame, tubeCorners(points[i - 1]!, points[i]!, high), cellOf(boardArt(part)), TUBE_GLOW);
}
