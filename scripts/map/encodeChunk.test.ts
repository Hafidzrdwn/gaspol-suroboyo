import { expect, test } from 'vitest';
import { readSigns } from '../../src/render/signs/signParts';
import { decodeChunk } from '../../src/world/decodeChunk';
import { ChunkMeshes } from './chunkMeshes';
import { encodeChunk } from './encodeChunk';

const SIGN = {
  z: 3.8,
  yaw: -1.57,
  width: 3.6,
  height: 0.9,
  art: 40,
  mount: 'board',
  poleAside: 2.65,
} as const;

function sampleChunk(x: number) {
  const out = new ChunkMeshes();
  out.addFace([10, 20], {
    layer: 'building',
    vertices: [
      [x, 20, 0],
      [12.34, 20, 0],
      [12.34, 20, 6.4],
    ],
    index: [0, 1, 2],
    normal: [0, -1, 0],
    tint: 6,
    facade: { along: [0, 23, 23], style: 40000 },
  });
  out.addProp({ kind: 'palm', form: 2 }, [30, 40], 1.5, 1.25);
  out.addDeck([10, 20], { at: [12, 21, 9.6], radius: 2.5, yaw: -1.57, style: 40000, tint: 7 });
  out.addSign({ ...SIGN, x: 10, y: 20 });
  return [...out.chunks.values()][0]!;
}

test('chunk yang dibaca balik sama dengan yang ditulis', async () => {
  const chunk = await decodeChunk(encodeChunk(sampleChunk(10)) as Uint8Array<ArrayBuffer>);
  expect(chunk).toMatchObject({ cx: 0, cy: 0 });
  const [mesh] = chunk.meshes;
  expect(mesh?.layer).toBe('building');
  expect([...mesh!.position]).toEqual([-11800, -10800, 0, -11566, -10800, 0, -11566, -10800, 640]);
  expect([...mesh!.normal.slice(0, 4)]).toEqual([0, -127, 0, 0]);
  expect([...mesh!.tint]).toEqual([6, 6, 6]);
  expect([...mesh!.facade!]).toEqual([0, 40000, 23, 40000, 23, 40000]);
  expect([...mesh!.index]).toEqual([0, 1, 2]);
  expect(chunk.props[0]).toMatchObject({ kind: 'palm', form: 2 });
  expect([...chunk.props[0]!.instances]).toEqual([-98, -88, 1.5, 1.25]);
  expect([...chunk.decks]).toEqual([-11600, -10700, 960, 250, -157, 40000 - 65536, 7]);
  expect(readSigns(chunk.signs)).toEqual([{ ...SIGN, x: -118, y: -108 }]);
});

test('titik di luar jangkauan Int16 ditolak', () => {
  expect(() => encodeChunk(sampleChunk(900))).toThrow('di luar jangkauan');
});
