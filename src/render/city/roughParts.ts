import { BUMP_KINDS, BUMP_RULES, type BumpKind } from '../../sim/roughRoad';
import type { DecodedMesh } from '../../world/decodeChunk';
import { BUMP_FIELDS } from '../../world/mapFormat';
import { LATERAL_ZERO, packTraits, RED_BOX_ORDER } from '../../world/roadTraits';
import { hash } from '../textures/noise';

/** Kuning-hitam paling umum, lalu putih-hitam, dan ada yang tidak dicat. */
const COATS = [
  { upTo: 0.6, tint: 16, lanes: 1 },
  { upTo: 0.82, tint: 24, lanes: 1 },
  { upTo: 1, tint: 20, lanes: 0 },
] as const;
const ASPHALT = 0;
const PROFILE = [-1, -0.62, 0, 0.62, 1] as const;
const RIM_POINTS = 14;
/** Di atas semua aspal, di bawah marka. */
const ORDER = RED_BOX_ORDER;
const INT8 = 127;

type RoughLayer = 'hump' | 'hole';
type RoughMesh = Omit<DecodedMesh, 'layer'> & { layer: RoughLayer };

interface Spot {
  x: number;
  y: number;
  /** Sepanjang dan melintang jalan, sebagai arah satuan. */
  along: readonly [x: number, y: number];
  halfLength: number;
  halfWidth: number;
  kind: BumpKind;
  random: (salt: number) => number;
}

class RoughSheet {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly tint: number[] = [];
  private readonly way: number[] = [];
  private readonly index: number[] = [];

  get size(): number {
    return this.tint.length;
  }

  point(at: readonly number[], normal: readonly number[], tint: number, way: readonly number[]): void {
    this.position.push(...at.map(Math.round));
    this.normal.push(...normal.map((n) => Math.round(n * INT8)), 0);
    this.tint.push(tint);
    this.way.push(...way.map(Math.round), ORDER);
  }

  join(...corners: number[]): void {
    this.index.push(...corners);
  }

  toMesh(layer: RoughLayer): RoughMesh {
    return {
      layer,
      position: Int16Array.from(this.position),
      normal: Int8Array.from(this.normal),
      tint: Uint8Array.from(this.tint),
      facade: null,
      way: Uint16Array.from(this.way),
      index: Uint32Array.from(this.index),
    };
  }
}

/** Gundukan melintang. Garis catnya miring, mengikuti jarak ke samping dan ke depan. */
function addHump(sheet: RoughSheet, { x, y, along, halfLength, halfWidth, random }: Spot): void {
  const { tint, lanes } = COATS.find(({ upTo }) => random(1) <= upTo)!;
  const traits = packTraits({ widthM: 0, lanes, tone: 0, hold: 0 });
  const heightCm = BUMP_RULES.speedBump.heightM * 100;
  const base = sheet.size;
  for (const u of PROFILE) {
    const lean = (2 * u * heightCm) / halfLength;
    const length = Math.hypot(lean, 1);
    const normal = [(along[0] * lean) / length, (along[1] * lean) / length, 1 / length];
    for (const side of [-1, 1]) {
      const [ahead, left] = [u * halfLength, side * halfWidth];
      sheet.point(
        [
          x + along[0] * ahead - along[1] * left,
          y + along[1] * ahead + along[0] * left,
          heightCm * (1 - u * u),
        ],
        normal,
        tint,
        [LATERAL_ZERO, left + halfWidth + ahead + halfLength, traits],
      );
    }
  }
  for (let i = base; i < base + 2 * (PROFILE.length - 1); i += 2)
    sheet.join(i, i + 2, i + 3, i, i + 3, i + 1);
}

/** Lubang bertepi tidak rata, atau kotak tambalan. Letak terhadap pusatnya dibaca shader. */
function addHole(sheet: RoughSheet, { x, y, along, halfLength, halfWidth, kind, random }: Spot): void {
  const isPatch = kind === 'patch';
  const traits = packTraits({ widthM: 0, lanes: Number(isPatch), tone: Math.floor(random(2) * 8), hold: 0 });
  const center = sheet.size;
  const up = [0, 0, 1];
  sheet.point([x, y, 0], up, ASPHALT, [LATERAL_ZERO, 100, traits]);
  const count = isPatch ? 4 : RIM_POINTS;
  for (let i = 0; i < count; i++) {
    const angle = ((i + 0.5) / count) * 2 * Math.PI;
    const reach = isPatch ? Math.SQRT2 : 0.82 + 0.3 * random(10 + i);
    const [ahead, left] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    const [a, l] = [ahead * halfLength, left * halfWidth];
    const [east, north] = isPatch
      ? [ahead, left]
      : [(along[0] * ahead - along[1] * left) / reach, (along[1] * ahead + along[0] * left) / reach];
    sheet.point([x + along[0] * a - along[1] * l, y + along[1] * a + along[0] * l, 0], up, ASPHALT, [
      LATERAL_ZERO + east * 100,
      100 + north * 100,
      traits,
    ]);
    sheet.join(center, center + 1 + i, center + 1 + ((i + 1) % count));
  }
}

/** Polisi tidur dan lubang dari data yang sama dengan fisika. */
export function roughMeshes(bumps: Int16Array): RoughMesh[] {
  const [humps, holes] = [new RoughSheet(), new RoughSheet()];
  for (let i = 0; i < bumps.length; i += BUMP_FIELDS) {
    const [x, y, yaw, halfLength, halfWidth, kind] = bumps.subarray(i, i + BUMP_FIELDS) as unknown as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const spot: Spot = {
      x,
      y,
      along: [Math.cos(yaw / 100), Math.sin(yaw / 100)],
      halfLength,
      halfWidth,
      kind: BUMP_KINDS[kind]!,
      random: (salt) => hash(x, y, salt),
    };
    if (spot.kind === 'speedBump') addHump(humps, spot);
    else addHole(holes, spot);
  }
  return [humps.toMesh('hump'), holes.toMesh('hole')];
}
