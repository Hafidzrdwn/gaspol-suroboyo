import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import type { MapManifest } from '../../src/world/mapFormat';
import {
  type ArtGroup,
  ATLAS,
  artOf,
  BANNERS,
  BILLBOARDS,
  BOARD_PARTS,
  CHIPS,
  cellOf,
  GATES,
  LOGOS,
  MENUS,
  MURALS,
  POSTERS,
  SHOPS,
  TOTEMS,
} from '../../src/world/signArt';

/** Nama jalan di papan hijau ikut peta, jadi peta dibangun lebih dulu. */
const { streets } = JSON.parse(readFileSync('public/map/pusat-a/manifest.json', 'utf8')) as MapManifest;

const cellsOf = (group: ArtGroup, items: readonly object[]) =>
  items.map((item, n) => ({ group, n, ...cellOf(artOf(group, n)), ...item }));

const job = {
  ...ATLAS,
  cells: [
    ...cellsOf(
      'board',
      BOARD_PARTS.map((part) => ({ part })),
    ),
    ...cellsOf('shop', SHOPS),
    ...cellsOf('banner', BANNERS),
    ...cellsOf('menu', MENUS),
    ...cellsOf('billboard', BILLBOARDS),
    ...cellsOf('poster', POSTERS),
    ...cellsOf('mural', MURALS),
    ...cellsOf('gate', GATES),
    ...cellsOf('logo', LOGOS),
    // Lis memakai warna dari logonya.
    ...cellsOf(
      'chip',
      CHIPS.map((chip) => ({ ...LOGOS.find(({ id }) => id === chip.of), ...chip })),
    ),
    ...cellsOf('totem', TOTEMS),
    ...cellsOf(
      'wide',
      BILLBOARDS.map((ad) => ({ ...ad, look: 'lebar' })),
    ),
    ...cellsOf(
      'street',
      streets.map((name) => ({ name })),
    ),
  ],
};
const painter = spawnSync('python', ['scripts/signs/paint.py'], {
  input: JSON.stringify(job),
  stdio: ['pipe', 'inherit', 'inherit'],
});
if (painter.status !== 0) throw new Error('Papan gagal dilukis. Butuh Python 3 dengan pillow dan numpy.');
writeFileSync('data/signs/painted.json', `${JSON.stringify({ height: ATLAS.height, streets })}\n`);
