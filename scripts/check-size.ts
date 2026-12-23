import { globSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gzipSync } from 'node:zlib';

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
const mapFiles = files.filter((path) => path.startsWith(join(DIST, 'map')));
const beforeDriving = files.filter((path) => !/^c_.*\.gspl$/.test(basename(path)));

const budgets = [
  { label: 'JavaScript awal', bytes: total(initialJs), limit: 450 * KB },
  { label: 'Unduhan sampai berkendara', bytes: total(beforeDriving), limit: 6 * MB },
  { label: 'Seluruh peta', bytes: total(mapFiles), limit: 12 * MB },
];

for (const { label, bytes, limit } of budgets) {
  const verdict = bytes <= limit ? 'ok' : 'LEWAT';
  console.log(`${verdict}  ${label}: ${(bytes / KB).toFixed(1)} KB dari ${limit / KB} KB`);
}
if (budgets.some(({ bytes, limit }) => bytes > limit)) process.exit(1);
