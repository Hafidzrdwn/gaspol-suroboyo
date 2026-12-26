import { expect, test } from 'vitest';
import { readSigns } from '../../src/render/signs/signParts';
import { decodeChunk } from '../../src/world/decodeChunk';
import { CHUNK_SIZE_M } from '../../src/world/mapFormat';
import { artOf, MAX_STREETS, SHOPS } from '../../src/world/signArt';
import { buildFixture } from './fixture';
import { checkConnection, validateArea } from './validateArea';

const build = buildFixture();

test('fixture menjadi chunk yang utuh', async () => {
  expect(await validateArea(build)).toEqual([]);
  expect(build.buildings.map(({ id }) => id)).toEqual(['way/10', 'way/11']);
  expect(build.blocked.map(({ name }) => name)).toEqual(['Di Tengah Jalan']);
  expect(build.buildings[1]?.height).toBeCloseTo(9.6);

  const files = [...build.files].filter(([name]) => name.startsWith('c_'));
  const chunks = await Promise.all(files.map(([, bytes]) => decodeChunk(bytes as Uint8Array<ArrayBuffer>)));
  const layers = new Set(chunks.flatMap(({ meshes }) => meshes.map(({ layer }) => layer)));
  expect(layers).toEqual(
    new Set(['ground', 'water', 'road', 'sidewalk', 'kerb', 'marking', 'building', 'gable', 'roof']),
  );
});

test('ruko di tepi jalan mendapat papan dengan gambar yang ada', async () => {
  const files = [...build.files].filter(([name]) => name.startsWith('c_'));
  const chunks = await Promise.all(files.map(([, bytes]) => decodeChunk(bytes as Uint8Array<ArrayBuffer>)));
  const signs = chunks.flatMap((chunk) => readSigns(chunk.signs));
  expect(signs.length).toBeGreaterThan(0);
  expect(signs.every(({ art }) => art < artOf('street', MAX_STREETS))).toBe(true);
  expect(new Set(SHOPS.map(({ name }) => name)).size).toBeGreaterThanOrEqual(60);
});

test('jembatan berpagar di kedua sisinya, jalannya tetap terbuka, dan titik mulai di lajur kiri', async () => {
  const files = [...build.files].filter(([name]) => name.startsWith('c_'));
  const chunks = await Promise.all(files.map(([, bytes]) => decodeChunk(bytes as Uint8Array<ArrayBuffer>)));
  const rails = chunks.flatMap(({ cx, cy, props }) =>
    props
      .filter(({ kind }) => kind === 'railing')
      .flatMap(({ instances }) =>
        Array.from({ length: instances.length / 4 }, (_, i) => [
          instances[i * 4]! + (cx + 0.5) * CHUNK_SIZE_M,
          instances[i * 4 + 1]! + (cy + 0.5) * CHUNK_SIZE_M,
        ]),
      ),
  );
  const onDeck = rails.filter(([x, y]) => Math.abs(x!) < 6 && Math.abs(y! + 105) < 12).map(([x]) => x!);
  expect(onDeck.filter((x) => x > 2).length).toBeGreaterThan(10);
  expect(onDeck.filter((x) => x < -2).length).toBeGreaterThan(10);
  expect(onDeck.every((x) => Math.abs(x) > 2)).toBe(true);
  expect(build.manifest.start?.yaw).toBeCloseTo(0);
  expect(build.manifest.start?.y).toBeGreaterThan(0);
});

test('graf yang tercerai-berai menggagalkan build', () => {
  const isolated = build.graph.edges.filter(({ name }) => name !== 'Jalan Timur' && name !== 'Jalan Searah');
  const [first, ...rest] = isolated.map((edge, i) => ({ ...edge, from: i * 2, to: i * 2 + 1 }));
  const edges = [first!, ...rest];
  const nodes = new Map(
    edges.flatMap(
      ({ from, to, points }) =>
        [
          [from, points[0]!],
          [to, points.at(-1)!],
        ] as const,
    ),
  );
  expect(checkConnection([{ nodes, edges }]).join()).toContain('Graf utama hanya memuat');
  expect(checkConnection([build.graph])).toEqual([]);
});
