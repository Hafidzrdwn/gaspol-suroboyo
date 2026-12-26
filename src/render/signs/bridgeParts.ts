import { artOf, aspectOf, BILLBOARDS, cellOf } from '../../world/signArt';
import { flipped, moved } from '../city/frames';
import type { Frame } from '../city/partSheet';
import { GLOW, type Hung } from './signParts';

const GROUND_M = -0.08;
const STEEL = 31;
const WHITE = 29;
const CONCRETE = 20;
const RED = 17;
const CLADDING = 28;
const ROOF = { backM: 0.55, thickM: 0.22, legM: 0.9, everyM: 2.4 } as const;
const PYLON_THICK_M = 0.06;
/** Lantai jembatan selebar 1,8 m. Ujungnya terbuka selebar tangga. */
const DECK = {
  halfM: 0.9,
  thickM: 0.45,
  parapetM: 1.15,
  roofM: 2.55,
  eavesM: 1.15,
  postEveryM: 3.4,
  mouthM: 1.65,
  pillarM: 0.35,
} as const;
const AD = { width: 6.2, share: 0.55 } as const;
const STAIRS = { steps: 13, halfM: 0.75, thickM: 0.24, pillarShare: 0.4, railM: 1 } as const;

const otherWide = (art: number) => artOf('wide', (art - artOf('wide', 0) + 3) % BILLBOARDS.length);

/** Iklan melintang di tepi atap, di depan rangka besi. */
export function hangRoofBoard({ sign, frame, z, near, far }: Hung): void {
  const half = sign.width / 2;
  const u = [-half, half] as const;
  far.sign.picture(frame, { u, v: -ROOF.backM, z }, cellOf(sign.art), { glow: GLOW.roof });
  far.metal.block(frame, { u, v: [-ROOF.backM - ROOF.thickM, -ROOF.backM - 0.01], z }, STEEL, true);
  const legs = Math.ceil(sign.width / ROOF.everyM);
  for (let n = 0; n <= legs; n++) {
    const at = -half + 0.1 + (n / legs) * (sign.width - 0.2);
    const back = -ROOF.backM - ROOF.thickM;
    const post = { u: [at - 0.05, at + 0.05], v: [back - 0.1, back], z: [z[0] - ROOF.legM, z[1]] } as const;
    near.metal.block(frame, post, STEEL, true);
  }
}

/** Dua tiang putih dan muka polos. Papan penyewanya dipasang terpisah. */
export function hangPylon({ sign, frame, z, far, near }: Hung): void {
  const half = sign.width / 2;
  const v = [-PYLON_THICK_M, PYLON_THICK_M] as const;
  far.metal.block(frame, { u: [-half, half], v, z }, STEEL, true);
  for (const at of [-half, half])
    far.metal.block(
      frame,
      { u: [at - 0.09, at + 0.09], v: [-0.12, 0.12], z: [GROUND_M, z[1] + 0.25] },
      WHITE,
      true,
    );
  near.trim.block(
    frame,
    { u: [-half - 0.25, half + 0.25], v: [-0.3, 0.3], z: [GROUND_M, 0.35] },
    CONCRETE,
    true,
  );
}

function deckAds({ sign, frame, far }: Hung, deck: number): void {
  const width = Math.min(AD.width, sign.width * AD.share);
  const u = [-width / 2, width / 2] as const;
  const z = [deck - DECK.thickM, deck - DECK.thickM + width / aspectOf('wide')] as const;
  const v = DECK.halfM + 0.14;
  far.metal.block(frame, { u, v: [-v + 0.01, v - 0.01], z }, STEEL, true);
  far.sign.picture(frame, { u, v, z }, cellOf(sign.art), { glow: GLOW.bridge });
  far.sign.picture(flipped(frame), { u, v, z }, cellOf(otherWide(sign.art)), { glow: GLOW.bridge });
}

/** Jembatan penyeberangan beratap dengan dinding seng bergaris dan iklan di tengahnya. */
export function hangBridge(hung: Hung): void {
  const { sign, frame, near, far } = hung;
  const [half, deck] = [sign.width / 2, sign.z];
  const u = [-half, half] as const;
  const walls = [-half + DECK.mouthM, half - DECK.mouthM] as const;
  far.trim.block(frame, { u, v: [-DECK.halfM, DECK.halfM], z: [deck - DECK.thickM, deck] }, CONCRETE, true);
  for (const side of [frame, flipped(frame)]) {
    const v = [DECK.halfM - 0.06, DECK.halfM] as const;
    far.metal.block(side, { u: walls, v, z: [deck, deck + DECK.parapetM] }, CLADDING, true);
    far.metal.block(side, { u, v: [DECK.halfM, DECK.halfM + 0.08], z: [deck - 0.5, deck - 0.15] }, RED);
  }
  const eaves = [-DECK.eavesM, DECK.eavesM] as const;
  far.metal.block(frame, { u, v: eaves, z: [deck + DECK.roofM, deck + DECK.roofM + 0.08] }, WHITE, true);
  const bays = Math.ceil(sign.width / DECK.postEveryM);
  for (let n = 0; n <= bays; n++) {
    const at = -half + 0.05 + (n / bays) * (sign.width - 0.1);
    for (const v of [-DECK.halfM, DECK.halfM - 0.07])
      near.metal.block(
        frame,
        { u: [at - 0.04, at + 0.04], v: [v, v + 0.07], z: [deck, deck + DECK.roofM] },
        RED,
        true,
      );
  }
  for (const at of [-half + DECK.pillarM, half - DECK.pillarM])
    far.trim.block(
      frame,
      { u: [at - 0.25, at + 0.25], v: [-0.3, 0.3], z: [GROUND_M, deck - DECK.thickM] },
      CONCRETE,
      true,
    );
  deckAds(hung, deck);
}

/** Tangga lurus yang turun sejajar trotoar. `out` arah turunnya. */
export function hangStairs({ sign, frame, near, far }: Hung): void {
  const [run, deck] = [sign.width, sign.z];
  const { steps, halfM, thickM, pillarShare, railM } = STAIRS;
  for (let n = 0; n < steps; n++) {
    const z = deck * (1 - (n + 1) / (steps + 1));
    const v = [(n / steps) * run, ((n + 1) / steps) * run + 0.04] as const;
    far.trim.block(frame, { u: [-halfM, halfM], v, z: [z - thickM, z] }, CONCRETE, true);
  }
  const at = run * pillarShare;
  const pillar = { u: [-0.2, 0.2], v: [at - 0.2, at + 0.2] } as const;
  far.trim.block(frame, { ...pillar, z: [GROUND_M, deck * (1 - pillarShare) - thickM] }, CONCRETE, true);
  const back = -2 * DECK.halfM;
  far.metal.block(
    frame,
    { u: [-halfM - 0.08, halfM + 0.08], v: [back, back + 0.06], z: [deck, deck + DECK.parapetM] },
    CLADDING,
    true,
  );
  const side: Frame = { ...frame, along: frame.out, out: [-frame.along[0], -frame.along[1]] };
  for (const aside of [-halfM, halfM]) {
    const rail = moved(side, 0, aside);
    for (const high of [railM, railM / 2]) near.metal.wire(rail, [0, deck + high], [run, high], 0.06, RED);
    for (let n = 0; n <= 5; n++) {
      const foot = deck * (1 - n / 5);
      const u = [(n / 5) * run - 0.025, (n / 5) * run + 0.025] as const;
      near.metal.block(rail, { u, v: [-0.025, 0.025], z: [foot - 0.1, foot + railM] }, RED, true);
    }
  }
}
