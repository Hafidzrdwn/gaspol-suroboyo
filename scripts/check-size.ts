import { globSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chunkCoord, type MapManifest } from '../src/world/mapFormat';

const DIST = 'dist';
const KB = 1024;
const MB = 1024 * KB;
const COMPRESSIBLE = /\.(html|js|css|svg|json|webmanifest)$/;

const transferSize = (path: string) =>
  COMPRESSIBLE.test(path) ? gzipSync(readFileSync(path)).length : statSync(path).size;
const total = (paths: string[]) => paths.reduce((sum, path) => sum + transferSize(path), 0);

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const initialJs = [...html.matchAll(/(?:src|href)="\/([^"]+\.js)"/g)].map((match) =>
  join(DIST, match[1] ?? ''),
);
if (initialJs.length === 0) throw new Error('Skrip awal tidak ditemukan di dist/index.html');

const files = globSync(`${DIST}/**/*.*`).filter((path) => statSync(path).isFile());
const inside = (folder: string) => files.filter((path) => path.startsWith(join(DIST, folder)));
const [mapFiles, soundFiles] = [inside('map'), inside('sounds')];

/** Chunk yang dimuat sebelum permainan dibuka: satu cincin di sekitar titik mulai. */
function isNearStart(path: string): boolean {
  const match = /^c_(-?\d+)_(-?\d+)\.gspl$/.exec(basename(path));
  if (!match) return true;
  return [match[1], match[2]].every((coord, axis) => Math.abs(Number(coord) - startChunk[axis]!) <= 1);
}
const manifests = files.filter((path) => basename(path) === 'manifest.json' && path.includes('map'));
const start = manifests
  .map((path) => (JSON.parse(readFileSync(path, 'utf8')) as MapManifest).start)
  .find((pose) => pose !== null);
if (!start) throw new Error('Titik mulai tidak ditemukan di manifest peta');
const startChunk = [chunkCoord(start.x), chunkCoord(start.y)];
// Suara baru diunduh setelah kotanya tampil.
const beforeDriving = files.filter((path) => isNearStart(path) && !soundFiles.includes(path));

const budgets = [
  { label: 'JavaScript awal', bytes: total(initialJs), limit: 450 * KB },
  { label: 'Unduhan sampai berkendara', bytes: total(beforeDriving), limit: 6 * MB },
  { label: 'Seluruh peta', bytes: total(mapFiles), limit: 12 * MB },
  { label: 'Berkas suara', bytes: total(soundFiles), limit: 1.5 * MB },
];

for (const { label, bytes, limit } of budgets) {
  const verdict = bytes <= limit ? 'ok' : 'LEWAT';
  console.log(`${verdict}  ${label}: ${(bytes / KB).toFixed(1)} KB dari ${limit / KB} KB`);
}
if (budgets.some(({ bytes, limit }) => bytes > limit)) process.exit(1);
