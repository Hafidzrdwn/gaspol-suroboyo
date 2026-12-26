import { expect, test } from 'vitest';
import { readSigns } from '../../src/render/signs/signParts';
import { decodeChunk } from '../../src/world/decodeChunk';
import { artOf, MAX_STREETS, SHOPS } from '../../src/world/signArt';
import { assembleArea } from './assembleArea';
import { FIXTURE, FIXTURE_AREA } from './fixture';
import { StreetNames } from './streetNames';
import { checkConnection, validateArea } from './validateArea';

const build = assembleArea({
  area: FIXTURE_AREA,
  neighbors: {},
  data: FIXTURE,
  signalData: null,
  shopData: null,
  names: new StreetNames(),
  landmarks: [],
  across: [],
  places: [],
  start: {
    road: 'Jalan Timur',
    ...FIXTURE.elements.flatMap((e) => (e.type === 'way' ? e.geometry : []))[1]!,
  },
});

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

test('jembatan berpagar, jalannya tetap terbuka, dan titik mulai di lajur kiri', () => {
  const crossesDeck = build.walls.filter(([a, b]) => {
    const nearRiver = Math.min(a[1], b[1]) > -125 && Math.max(a[1], b[1]) < -85;
    return nearRiver && Math.min(a[0], b[0]) < 2 && Math.max(a[0], b[0]) > -2;
  });
  expect(crossesDeck).toEqual([]);
  const rails = build.walls.filter(
    ([a, b]) => Math.abs(a[0]) < 4 && Math.abs(b[0]) < 4 && Math.abs(a[1] + 105) < 20,
  );
  expect(rails.length).toBeGreaterThanOrEqual(2);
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
