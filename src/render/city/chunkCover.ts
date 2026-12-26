import type { DecodedChunk } from '../../world/decodeChunk';
import { chunkCenter } from '../../world/mapFormat';
import type { PackedChunk } from './packChunk';
import { eachWall } from './walls';

/** Isi chunk dibagi sekian kotak per sisi, jadi satu menara tidak membuat seluruh chunk terhitung tinggi. */
export const COVER_SPLIT = 8;
export const WALL_FIELDS = 5;
/** Dinding yang lebih pendek hampir tidak menutupi apa-apa. */
const LEAST_WALL = { lengthM: 0.8, heightM: 4.5 } as const;
/** Dinding yang dasarnya lebih tinggi dari ini masih bisa dilihat dari kolongnya. */
const GROUNDED_CM = 30;

/** Dipakai untuk mencari chunk yang seluruh isinya tertutup gedung. */
export interface ChunkCover {
  /** Kiri, bawah, kanan, dan atas dalam meter dunia, sumbu sim. */
  box: readonly [number, number, number, number];
  /** Tinggi tertinggi di tiap kotak, baris demi baris dari kiri bawah. */
  tops: Float32Array;
  /** Yang tertinggi dari semuanya. */
  top: number;
  /** Dinding yang menutupi pandangan: ax, ay, bx, by, dan tingginya. */
  walls: Float32Array;
}

type Box = [number, number, number, number];

function boundsOf(position: Int16Array): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i += 4) {
    const [x, y] = [position[i]!, position[i + 1]!];
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return box;
}

/** Tiap segitiga mengisi semua kotak yang disentuhnya, jadi tidak ada yang lebih rendah dari aslinya. */
function topsOf({ position, index }: PackedChunk, [left, low, right, high]: Box): Float32Array {
  const tops = new Float32Array(COVER_SPLIT * COVER_SPLIT);
  const cellOf = (value: number, from: number, to: number) =>
    Math.min(COVER_SPLIT - 1, Math.floor(((value - from) / (to - from || 1)) * COVER_SPLIT));
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 4, index[i + 1]! * 4, index[i + 2]! * 4];
    const top = Math.max(position[a + 2]!, position[b + 2]!, position[c + 2]!) / 100;
    const x0 = cellOf(Math.min(position[a]!, position[b]!, position[c]!), left, right);
    const x1 = cellOf(Math.max(position[a]!, position[b]!, position[c]!), left, right);
    const y0 = cellOf(Math.min(position[a + 1]!, position[b + 1]!, position[c + 1]!), low, high);
    const y1 = cellOf(Math.max(position[a + 1]!, position[b + 1]!, position[c + 1]!), low, high);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const cell = y * COVER_SPLIT + x;
        tops[cell] = Math.max(tops[cell]!, top);
      }
  }
  return tops;
}

function wallsOf({ cx, cy, meshes }: DecodedChunk): Float32Array {
  const building = meshes.find(({ layer }) => layer === 'building');
  if (!building) return new Float32Array();
  const { position } = building;
  const [x, y] = [chunkCenter(cx), chunkCenter(cy)];
  const walls: number[] = [];
  eachWall(building, (first, _style, { lengthM, heightM }) => {
    const [a, b] = [first * 3, (first + 1) * 3];
    if (lengthM < LEAST_WALL.lengthM || heightM < LEAST_WALL.heightM || position[a + 2]! > GROUNDED_CM)
      return;
    walls.push(x + position[a]! / 100, y + position[a + 1]! / 100);
    walls.push(x + position[b]! / 100, y + position[b + 1]! / 100, heightM);
  });
  return Float32Array.from(walls);
}

export function coverOf(chunk: DecodedChunk, mesh: PackedChunk): ChunkCover {
  const [left, low, right, high] = boundsOf(mesh.position);
  const [x, y] = [chunkCenter(chunk.cx), chunkCenter(chunk.cy)];
  const tops = topsOf(mesh, [left, low, right, high]);
  return {
    box: [x + left / 100, y + low / 100, x + right / 100, y + high / 100],
    tops,
    top: Math.max(...tops),
    walls: wallsOf(chunk),
  };
}
