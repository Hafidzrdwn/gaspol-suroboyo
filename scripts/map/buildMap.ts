import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { AREAS, type Area } from './areas';
import { type AreaBuild, assembleArea } from './assembleArea';
import type { Side } from './colliders';
import { edgeLength, mainGraphShare } from './junctions';
import type { LandmarkEntry, PlaceEntry, StartEntry } from './landmarks';
import type { OsmData } from './osm';
import { renderPreview } from './renderPreview';
import { validateArea } from './validateArea';

const KB = 1024;
const readJson = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;

function neighborsOf({ bounds }: Area): Partial<Record<Side, string>> {
  const sides: Partial<Record<Side, string>> = {};
  for (const other of AREAS) {
    const sameColumn = other.bounds.west === bounds.west && other.bounds.east === bounds.east;
    const sameRow = other.bounds.south === bounds.south && other.bounds.north === bounds.north;
    if (sameColumn && other.bounds.south === bounds.north) sides.north = other.id;
    if (sameColumn && other.bounds.north === bounds.south) sides.south = other.id;
    if (sameRow && other.bounds.west === bounds.east) sides.east = other.id;
    if (sameRow && other.bounds.east === bounds.west) sides.west = other.id;
  }
  return sides;
}

function writeArea(build: AreaBuild): void {
  const folder = `public/map/${build.manifest.id}`;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  for (const [name, bytes] of build.files) writeFileSync(`${folder}/${name}`, bytes);
  writeFileSync(`${folder}/manifest.json`, JSON.stringify(build.manifest));
}

function report(build: AreaBuild): void {
  const { graph, buildings, blocked, walls, manifest, files, signals } = build;
  const approaches = signals.flatMap((signal) => signal.approaches);
  const kilometres = graph.edges.reduce((sum, edge) => sum + edgeLength(edge), 0) / 1000;
  const bytes = [...files.values()].reduce((sum, file) => sum + file.length, 0);
  const count = (kind: string) => manifest.places.filter((place) => place.kind === kind).length;
  const named = blocked.map(({ name }) => name).filter(Boolean);
  console.log(`
${manifest.id}
  Jalan            ${graph.edges.length} sisi, ${kilometres.toFixed(1)} km, ${(mainGraphShare(graph) * 100).toFixed(1)}% di graf utama
  Gedung           ${buildings.length}, dibuang karena dilewati jalan ${blocked.length} (${named.join(', ') || 'tanpa nama'})
  Gedung sintetis  0
  Dinding          ${walls.length} ruas
  Lampu merah      ${signals.length} persimpangan, ${approaches.filter(({ pole }) => pole).length} tiang untuk ${approaches.length} arah datang
  Chunk            ${manifest.chunks.length}
  Ukuran           ${(bytes / KB).toFixed(0)} KB
  Tempat           ${count('fuel')} SPBU, ${count('repair')} bengkel
  Landmark         ${manifest.landmarks.map(({ id }) => id).join(', ')}
  Tidak ketemu     ${build.missingLandmarks.join(', ') || 'tidak ada'}`);
}

/** Simpul di garis batas harus ada di kedua petak supaya rute bisa menyeberang. */
function checkSeams(builds: readonly AreaBuild[]): string[] {
  const cuts = builds.map(({ graph }) => new Set([...graph.nodes.keys()].filter((id) => id < 0)));
  const [first, second] = cuts;
  if (!first || !second) return [];
  const shared = [...first].filter((id) => second.has(id)).length;
  console.log(`\nSambungan antar petak: ${shared} jalan`);
  return shared > 0 ? [] : ['Tidak ada jalan yang tersambung antar petak'];
}

const landmarks = readJson<LandmarkEntry[]>('data/landmarks.json');
const { places, start } = readJson<{ places: PlaceEntry[]; start: StartEntry }>('data/places.json');
const builds: AreaBuild[] = [];
const problems: string[] = [];
for (const area of AREAS) {
  const raw = `data/raw/${area.id}.json`;
  const signalFile = `data/raw/signals-${area.id}.json`;
  if (!existsSync(raw)) {
    console.log(`${raw} belum ada, petak dilewati. Jalankan npm run map:fetch dulu.`);
    continue;
  }
  const build = assembleArea({
    area,
    neighbors: neighborsOf(area),
    data: readJson<OsmData>(raw),
    signalData: existsSync(signalFile) ? readJson<OsmData>(signalFile) : null,
    landmarks: landmarks.filter((landmark) => landmark.area === area.id),
    places,
    start,
    across: builds.flatMap(({ planted }) => planted),
  });
  report(build);
  writeFileSync(`data/preview-${area.id}.svg`, renderPreview(build));
  problems.push(...(await validateArea(build)).map((problem) => `${area.id}: ${problem}`));
  builds.push(build);
}
problems.push(...checkSeams(builds));
if (problems.length > 0) {
  console.error(`\nGagal, peta tidak ditulis:\n${problems.join('\n')}`);
  process.exit(1);
}
builds.forEach(writeArea);
