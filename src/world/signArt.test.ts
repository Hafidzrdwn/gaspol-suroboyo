import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ATLAS } from './signArt';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

it('lembar papan digambar dari daftar jalan dan susunan yang sama dengan peta', () => {
  const painted = read('data/signs/painted.json');
  expect(painted.streets, 'jalankan npm run signs:build').toEqual(
    read('public/map/pusat-a/manifest.json').streets,
  );
  expect(painted.height, 'jalankan npm run signs:build').toBe(ATLAS.height);
});
