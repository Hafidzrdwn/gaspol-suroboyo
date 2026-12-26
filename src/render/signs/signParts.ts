import { artOf, BILLBOARDS, cellOf } from '../../world/signArt';
import { SIGN_FIELDS, SIGN_MOUNTS, type Sign, type SignMount } from '../../world/signFormat';
import { flipped } from '../city/frames';
import type { Frame, Sheets } from '../city/partSheet';
import { hangBridge, hangPylon, hangRoofBoard, hangStairs } from './bridgeParts';
import { hangBunting, hangCable, hangGate, hangLights } from './spanParts';

const STEEL = 31;
const WHITE = 29;
const GROUND_M = -0.08;
/** Muka papan toko melewati pilar dan lis gedung. */
const BOARD_OUT_M = 0.36;
const BLADE_GAP_M = 0.4;
const BLADE_THICK_M = 0.14;
const PASTED_M = 0.03;
const BILLBOARD_THICK_M = 0.36;
/** Terang papan di malam hari, 0 sampai 100. */
export const GLOW: Record<SignMount, number> = {
  board: 42,
  blade: 60,
  banner: 0,
  billboard: 75,
  guide: 14,
  flat: 0,
  gate: 20,
  cable: 0,
  lights: 0,
  plate: 16,
  roof: 80,
  pylon: 0,
  bridge: 70,
  stairs: 0,
  bunting: 0,
};
/** Tempelan digambar di atas dinding di belakangnya. */
const PASTED_ORDER = 24;

export interface Hung {
  sign: Sign;
  frame: Frame;
  z: readonly [low: number, high: number];
  near: Sheets;
  far: Sheets;
}

const HANG: Record<SignMount, (hung: Hung) => void> = {
  board({ sign, frame, z, near, far }) {
    const u = [-sign.width / 2, sign.width / 2] as const;
    far.sign.picture(frame, { u, v: BOARD_OUT_M, z }, cellOf(sign.art), { glow: GLOW.board });
    near.metal.block(frame, { u, v: [0, BOARD_OUT_M - 0.01], z }, STEEL, true);
  },
  blade({ sign, frame, z, near }) {
    const side: Frame = { ...frame, along: frame.out, out: [-frame.along[0], -frame.along[1]] };
    const u = [BLADE_GAP_M, BLADE_GAP_M + sign.width] as const;
    const half = BLADE_THICK_M / 2;
    near.metal.block(side, { u, v: [-half + 0.01, half - 0.01], z }, WHITE, true);
    for (const at of [z[0] + 0.3, z[1] - 0.3])
      near.metal.block(
        side,
        { u: [0, BLADE_GAP_M], v: [-0.03, 0.03], z: [at - 0.03, at + 0.03] },
        STEEL,
        true,
      );
    const options = { glow: GLOW.blade, isTurned: true };
    near.sign.picture(side, { u, v: half, z }, cellOf(sign.art), options);
    near.sign.picture(flipped(side), { u: [-u[1], -u[0]], v: half, z }, cellOf(sign.art), options);
  },
  banner({ sign, frame, z, near, far }) {
    const half = sign.width / 2;
    const u = [-half, half] as const;
    far.sign.picture(frame, { u, v: 0.02, z }, cellOf(sign.art));
    far.sign.picture(flipped(frame), { u, v: 0.02, z }, cellOf(sign.art));
    for (const at of u)
      near.metal.block(
        frame,
        { u: [at - 0.035, at + 0.035], v: [-0.035, 0.035], z: [GROUND_M, z[1] + 0.15] },
        STEEL,
        true,
      );
  },
  billboard({ sign, frame, z, near, far }) {
    const half = sign.width / 2;
    const u = [-half, half] as const;
    const thick = BILLBOARD_THICK_M / 2;
    const other = artOf('billboard', (sign.art - artOf('billboard', 0) + 3) % BILLBOARDS.length);
    far.sign.picture(frame, { u, v: thick, z }, cellOf(sign.art), { glow: GLOW.billboard });
    far.sign.picture(flipped(frame), { u, v: thick, z }, cellOf(other), { glow: GLOW.billboard });
    far.metal.block(frame, { u, v: [0.01 - thick, thick - 0.01], z }, STEEL, true);
    far.metal.drum(frame, 0.22, [GROUND_M, z[0]], STEEL);
    near.trim.block(frame, { u: [-0.42, 0.42], v: [-0.42, 0.42], z: [GROUND_M, 0.4] }, WHITE, true);
    near.metal.block(
      frame,
      { u: [-half - 0.1, half + 0.1], v: [-0.55, 0.55], z: [z[0] - 0.14, z[0] - 0.08] },
      STEEL,
      true,
    );
  },
  guide({ sign, frame, z, far }) {
    const u = [-sign.width / 2, sign.width / 2] as const;
    const middle = (z[0] + z[1]) / 2;
    const pole = -sign.poleAside;
    far.sign.picture(frame, { u, v: 0.06, z }, cellOf(sign.art), { glow: GLOW.guide });
    far.metal.block(frame, { u, v: [-0.02, 0.05], z }, STEEL, true);
    far.metal.block(
      frame,
      { u: [pole - 0.12, pole + 0.12], v: [-0.12, 0.12], z: [GROUND_M, z[1] + 0.2] },
      STEEL,
      true,
    );
    for (const at of [middle - 0.4, middle + 0.4])
      far.metal.block(
        frame,
        { u: [pole, u[1] - 0.3], v: [-0.12, -0.02], z: [at - 0.05, at + 0.05] },
        STEEL,
        true,
      );
  },
  plate({ sign, frame, z, near }) {
    const u = [-sign.width / 2, sign.width / 2] as const;
    near.metal.block(frame, { u, v: [-0.02, 0.02], z }, STEEL, true);
    for (const side of [frame, flipped(frame)])
      near.sign.picture(side, { u, v: 0.03, z }, cellOf(sign.art), { glow: GLOW.plate });
  },
  gate: hangGate,
  cable: hangCable,
  lights: hangLights,
  roof: hangRoofBoard,
  pylon: hangPylon,
  bridge: hangBridge,
  stairs: hangStairs,
  bunting: hangBunting,
  flat({ sign, frame, z, near }) {
    const u = [-sign.width / 2, sign.width / 2] as const;
    // Tulisan papan penunjuk menempel di muka papan, bukan di dinding.
    const v = sign.poleAside === 0 ? PASTED_M : 0.07;
    const glow = sign.poleAside === 0 ? GLOW.flat : GLOW.guide;
    near.sign.picture(frame, { u, v, z }, cellOf(sign.art), { glow, order: PASTED_ORDER });
  },
};

export function readSigns(signs: Int16Array): Sign[] {
  return Array.from({ length: signs.length / SIGN_FIELDS }, (_, i) => {
    const [x, y, z, yaw, width, height, art, mount, poleAside] = signs.subarray(
      i * SIGN_FIELDS,
    ) as unknown as number[];
    const metres = (cm: number | undefined) => cm! / 100;
    return {
      x: metres(x),
      y: metres(y),
      z: metres(z),
      yaw: metres(yaw),
      width: metres(width),
      height: metres(height),
      art: art!,
      mount: SIGN_MOUNTS[mount!]!,
      poleAside: metres(poleAside),
    };
  });
}

/** Papan, spanduk, dan tiangnya. Gambarnya terlihat dari jauh, rangkanya hanya dari dekat. */
export function addSignParts(signs: Int16Array, near: Sheets, far: Sheets): void {
  for (const sign of readSigns(signs)) {
    const [c, s] = [Math.cos(sign.yaw), Math.sin(sign.yaw)];
    const frame: Frame = { x: sign.x * 100, y: sign.y * 100, along: [-s, c], out: [c, s] };
    const z = [sign.z - sign.height / 2, sign.z + sign.height / 2] as const;
    HANG[sign.mount]({ sign, frame, z, near, far });
  }
}
