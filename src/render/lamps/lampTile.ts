import type { Lamp } from './lampPools';
import {
  FACING,
  GARDEN_WARMTH,
  LAMP_HEIGHT_M,
  LAMP_MAP_M,
  LAMP_MAP_PX,
  LAMP_TEXEL_M,
  LEAN_HEIGHT_M,
  lampUniforms,
  MOST_LIGHT,
} from './lampShader';

export const TILE_M = 64;
export const TILES = LAMP_MAP_M / TILE_M;
/** Titik peta per sisi petak. */
const SIDE = TILE_M / LAMP_TEXEL_M;
const TEXELS = SIDE * SIDE;
/** Cahaya satu lampu paling jauh sampai sini dari kepalanya. */
export const SPREAD_M = 28;

const { data } = lampUniforms.uLampMap.value.image as { data: Uint8Array };
export const wrap = (value: number, size: number) => ((value % size) + size) % size;

const cool = new Float32Array(TEXELS);
const warm = new Float32Array(TEXELS);
const leanX = new Float32Array(TEXELS);
const leanZ = new Float32Array(TEXELS);

/** Titik peta yang bisa terkena lampu di jarak ini dari tepi petak. */
const reachOf = (at: number): [from: number, to: number] => [
  Math.max(0, Math.floor((at - SPREAD_M) / LAMP_TEXEL_M)),
  Math.min(SIDE, (at + SPREAD_M) / LAMP_TEXEL_M),
];

/** Menambahkan cahaya satu lampu ke petak yang sudut kirinya di (left, top). */
function spread(lamp: Lamp, left: number, top: number): void {
  const { x, z, outX, outZ, warmth, pool } = lamp;
  const power = lamp.power * lamp.level;
  const high = warmth > GARDEN_WARMTH.from ? LAMP_HEIGHT_M.garden : LAMP_HEIGHT_M.street;
  const [fromX, toX] = reachOf(x - left);
  const [fromZ, toZ] = reachOf(z - top);
  for (let row = fromZ; row < toZ; row++) {
    const dz = top + (row + 0.5) * LAMP_TEXEL_M - z;
    for (let column = fromX; column < toX; column++) {
      const dx = left + (column + 0.5) * LAMP_TEXEL_M - x;
      const ahead = dx * outX + dz * outZ;
      const along = (dz * outX - dx * outZ) / pool.alongM;
      const out = ahead / (ahead > 0 ? pool.frontM : pool.backM);
      const far = out * out + along * along;
      if (far >= 4) continue;
      const edge = 1 - far / 4;
      const flat2 = dx * dx + dz * dz;
      const facing = (FACING * high) / Math.sqrt(flat2 + high * high) + 1 - FACING;
      const light = (power * edge * edge) / ((1 + 1.3 * far * far) * facing);
      const lean = light / Math.sqrt(flat2 + LEAN_HEIGHT_M * LEAN_HEIGHT_M);
      const i = row * SIDE + column;
      cool[i]! += light * (1 - warmth);
      warm[i]! += light * warmth;
      leanX[i]! -= dx * lean;
      leanZ[i]! -= dz * lean;
    }
  }
}

/** Terang disimpan sebagai akarnya, supaya tepi yang redup tidak bertingkat. */
const packed = (light: number) => Math.min(255, Math.round(Math.sqrt(light / MOST_LIGHT) * 255));

/** Melukis satu petak ke tempatnya di tekstur yang berulang. */
export function paintTile(lamps: Iterable<Lamp>, tx: number, tz: number): void {
  for (const sum of [cool, warm, leanX, leanZ]) sum.fill(0);
  for (const lamp of lamps) spread(lamp, tx * TILE_M, tz * TILE_M);
  const { value: texture } = lampUniforms.uLampMap;
  const first = (wrap(tz, TILES) * LAMP_MAP_PX + wrap(tx, TILES)) * SIDE;
  for (let row = 0; row < SIDE; row++) {
    const start = (first + row * LAMP_MAP_PX) * 4;
    for (let column = 0; column < SIDE; column++) {
      const i = row * SIDE + column;
      const at = start + column * 4;
      const total = cool[i]! + warm[i]! + 1e-6;
      data[at] = packed(cool[i]!);
      data[at + 1] = packed(warm[i]!);
      data[at + 2] = 128 + Math.round((127 * leanX[i]!) / total);
      data[at + 3] = 128 + Math.round((127 * leanZ[i]!) / total);
    }
    texture.addUpdateRange(start, SIDE * 4);
  }
  texture.needsUpdate = true;
}

/** Terang yang sudah dilukis di titik itu, dalam koordinat Three. */
export function readTile(x: number, z: number): number {
  const texelOf = (metres: number) => wrap(Math.floor(metres / LAMP_TEXEL_M), LAMP_MAP_PX);
  const at = (texelOf(z) * LAMP_MAP_PX + texelOf(x)) * 4;
  return ((data[at]! ** 2 + data[at + 1]! ** 2) / 255 ** 2) * MOST_LIGHT;
}
