import { chipCell, logoCell, stripCell, totemCell } from '../../world/signArt';
import { KIOSK, type Plot, STATION } from '../../world/siteLayout';
import { facingAlong, flipped, moved, wrap } from './frames';
import type { Block } from './partSheet';
import type { Kit } from './siteParts';

const WHITE = 29;
const STEEL = 31;
const OCHRE = 16;
const LEAF = 18;
const MINT = 26;
const GROUND_M = -0.08;
const CANOPY_M = [4.9, 5.9] as const;
const GLOW = { fascia: 70, ceiling: 30, lamp: 100, totem: 65, header: 45, pump: 25, panel: 30 } as const;

type Span = Block['u'];

/** Kanopi datar: lis merek di keempat sisi, langit-langit putih berlampu, dan tiang bundar gemuk. */
function canopy({ frame, far, near }: Kit, u: Span, v: Span, columns: ReadonlyArray<Span>): void {
  const roof = { u, v, z: CANOPY_M };
  far.metal.block(frame, roof, WHITE, true);
  wrap(far.sign, frame, roof, stripCell('semanggiStrip'), { glow: GLOW.fascia });
  const middle = (u[0] + u[1]) / 2;
  far.sign.picture(
    frame,
    { u: [middle - 2, middle + 2], v: v[1] + 0.03, z: CANOPY_M },
    logoCell('semanggi'),
    { glow: GLOW.fascia },
  );
  far.sign.ceiling(frame, { u, v, z: CANOPY_M[0] - 0.01 }, chipCell('white'), GLOW.ceiling);
  for (const [cu, cv] of columns) {
    far.trim.drum(moved(frame, cu, cv), 0.28, [0.1, CANOPY_M[0]], WHITE, 10);
    for (const side of [-1.7, 1.7]) {
      const lamp = { u: [cu + side - 0.45, cu + side + 0.45], v: [cv - 0.3, cv + 0.3] } as const;
      near.sign.ceiling(frame, { ...lamp, z: CANOPY_M[0] - 0.03 }, chipCell('lamp'), GLOW.lamp);
    }
  }
}

/** Pulau pompa: tepi belang, mesin bermuka dua, papan nama di atasnya, dan patok di ujung. */
function island({ frame, near, far }: Kit, { u, v }: Plot, pumps: readonly number[]): void {
  const base = { u, v, z: [-0.05, 0.18] } as const;
  far.trim.block(frame, base, WHITE, true);
  wrap(near.sign, frame, base, chipCell('hazard'), { everyM: 0.8 });
  const middle = (v[0] + v[1]) / 2;
  for (const at of pumps) {
    const body = { u: [at - 0.5, at + 0.5], v: [middle - 0.3, middle + 0.3] } as const;
    near.metal.block(frame, { ...body, z: [0.18, 1.75] }, WHITE, true);
    for (const [side, from, to] of [
      [frame, body.u[0], body.u[1]],
      [flipped(frame), -body.u[1], -body.u[0]],
    ] as const) {
      const face = side === frame ? body.v[1] : -body.v[0];
      near.sign.picture(side, { u: [from, to], v: face + 0.012, z: [0.2, 1.74] }, chipCell('pump'), {
        glow: GLOW.pump,
      });
      for (const hose of [from + 0.12, to - 0.12])
        near.metal.block(
          side,
          { u: [hose - 0.025, hose + 0.025], v: [face, face + 0.09], z: [0.5, 1.25] },
          0,
          true,
        );
    }
    const header = { u: [at - 0.6, at + 0.6], v: [middle - 0.12, middle + 0.12], z: [2.35, 2.75] } as const;
    near.metal.block(frame, header, WHITE, true);
    wrap(near.sign, frame, header, stripCell('semanggiStrip'), { glow: GLOW.header });
    near.metal.block(
      frame,
      { u: [at - 0.05, at + 0.05], v: [middle - 0.05, middle + 0.05], z: [1.75, 2.35] },
      STEEL,
      true,
    );
  }
  for (const end of [u[0] + 0.15, u[1] - 0.15])
    near.metal.drum(moved(frame, end, middle), 0.09, [0.18, 1], OCHRE, 6);
}

/** Totem harga tegak lurus jalan, jadi terbaca dari kedua arah. */
function totem({ frame, near, far }: Kit, { u, v }: Plot): void {
  const z: Span = [0.7, 5.5];
  far.trim.block(frame, { u, v, z: [GROUND_M, z[1]] }, WHITE, true);
  const side = facingAlong(frame);
  const options = { glow: GLOW.totem };
  far.sign.picture(side, { u: [-v[1], -v[0]], v: u[1] + 0.012, z }, totemCell('semanggi'), options);
  far.sign.picture(flipped(side), { u: v, v: 0.012 - u[0], z }, totemCell('semanggi'), options);
  wrap(near.sign, frame, { u, v, z: [GROUND_M, 0.5] }, chipCell('hazard'), { everyM: 1.2 });
}

/** Musala, toilet, dan pagar tanaman pendek bertulisan nama di antara dua jalan masuk. */
function surroundings({ frame, near, far }: Kit): void {
  const { prayerRoom, toilets, hedge } = STATION;
  far.trim.block(frame, { ...prayerRoom, z: [GROUND_M, 3.3] }, MINT, true);
  far.trim.block(frame, { ...toilets, z: [GROUND_M, 2.8] }, WHITE, true);
  const front = moved(frame, 0, prayerRoom.v[1]);
  near.metal.awning(front, [prayerRoom.u[0] - 0.2, prayerRoom.u[1]], 1.3, 2.55, 2.95, 12);
  for (const at of [4.7, 6, 7.3])
    near.trim.block(front, { u: [at - 0.42, at + 0.42], v: [0, 0.03], z: [0, 2.3] }, at === 6 ? 14 : LEAF);
  const small = moved(frame, 0, toilets.v[1]);
  for (const at of [9, 10.2])
    near.trim.block(small, { u: [at - 0.4, at + 0.4], v: [0, 0.03], z: [0, 2.05] }, STEEL);
  for (const [at, wall, id, z] of [
    [5, front, 'prayer', 3.05],
    [9.6, small, 'toilet', 2.45],
  ] as const) {
    const sign = { u: [at - 0.32, at + 0.32], v: 0.05, z: [z - 0.32, z + 0.32] } as const;
    near.sign.picture(wall, { ...sign, v: id === 'prayer' ? 1.36 : 0.05 }, chipCell(id), {
      glow: GLOW.panel,
    });
  }
  const bed = { ...hedge, z: [GROUND_M, 0.5] } as const;
  far.trim.block(frame, bed, WHITE, true);
  wrap(near.sign, frame, { ...hedge, z: [GROUND_M, 0.2] }, chipCell('kerb'), { everyM: 1 });
  near.trim.block(
    frame,
    { u: [hedge.u[0] + 0.12, hedge.u[1] - 0.12], v: [hedge.v[0] + 0.12, hedge.v[1] - 0.12], z: [0.5, 0.85] },
    LEAF,
    true,
  );
}

export function addStation(kit: Kit): void {
  const { frontIsland, backIsland } = STATION;
  const [front, back] = [4.4, -0.4];
  canopy(
    kit,
    [-8, 8],
    [-2.8, 7.2],
    [
      [-3.4, front],
      [3.4, front],
      [-3.4, back],
      [3.4, back],
    ],
  );
  island(kit, frontIsland, [-1.7, 1.7]);
  island(kit, backIsland, [-1.7, 1.7]);
  totem(kit, STATION.totem);
  surroundings(kit);
}

/** Petak sempit di tengah kota: satu pulau pompa di bawah kanopi kecil. */
export function addKiosk(kit: Kit): void {
  canopy(
    kit,
    [-5, 5],
    [-3.4, 3.8],
    [
      [-2, 0],
      [2, 0],
    ],
  );
  island(kit, KIOSK.frontIsland, [0]);
  totem(kit, KIOSK.totem);
}
