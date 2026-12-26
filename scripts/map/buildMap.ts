import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { AREAS as ALL_AREAS, type Area } from './areas';
import { type AreaBuild, assembleArea } from './assembleArea';
import type { Side } from './colliders';
import { edgeLength, mainGraphShare } from './junctions';
import type { LandmarkEntry, PlaceEntry, StartEntry } from './landmarks';
import type { OsmData } from './osm';
import { renderPreview } from './renderPreview';
import { StreetNames } from './streetNames';
import { checkConnection, validateArea } from './validateArea';

const KB = 1024;
const readJson = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const readIfAny = (path: string) => (existsSync(path) ? readJson<OsmData>(path) : null);
const rawFile = (id: string) => `data/raw/${id}.json`;

/** Petak yang belum diunduh dianggap tidak ada, jadi tepinya tetap berpagar. */
const AREAS = ALL_AREAS.filter(({ id }) => {
  const isReady = existsSync(rawFile(id));
  if (!isReady) console.log(`${rawFile(id)} belum ada, petak dilewati. Jalankan npm run map:fetch dulu.`);
  return isReady;
});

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
  const chainCount = (kind: string) => [...build.chains.values()].filter((chain) => chain === kind).length;
  const named = blocked.map(({ name }) => name).filter(Boolean);
  console.log(`
${manifest.id}
  Jalan            ${graph.edges.length} sisi, ${kilometres.toFixed(1)} km, ${(mainGraphShare(graph) * 100).toFixed(1)}% di graf utama
  Gedung           ${buildings.length}, dibuang karena dilewati jalan ${blocked.length} (${named.join(', ') || 'tanpa nama'})
  Rumah pengisi    ${buildings.filter(({ id }) => id.startsWith('infill/')).length}
  Dinding          ${walls.length} ruas
  Lampu merah      ${signals.length} persimpangan, ${approaches.filter(({ pole }) => pole).length} tiang untuk ${approaches.length} arah datang
  Chunk            ${manifest.chunks.length}
  Ukuran           ${(bytes / KB).toFixed(0)} KB
  Tempat           ${count('fuel')} SPBU, ${count('repair')} bengkel
  Waralaba         ${chainCount('minimart')} minimarket, ${chainCount('fastfood')} cepat saji, ${chainCount('cafe')} kafe
  Landmark         ${manifest.landmarks.map(({ id }) => id).join(', ')}
  Tidak ketemu     ${build.missingLandmarks.join(', ') || 'tidak ada'}`);
}

/** Simpul di garis batas harus ada di kedua petak supaya rute bisa menyeberang. */
function checkSeams(builds: readonly AreaBuild[]): string[] {
  const cuts = new Map(
    builds.map(({ manifest, graph }) => [
      manifest.id,
      new Set([...graph.nodes.keys()].filter((id) => id < 0)),
    ]),
  );
  return AREAS.flatMap((area) => {
    const south = neighborsOf(area).south;
    if (!south) return [];
    const shared = [...cuts.get(area.id)!].filter((id) => cuts.get(south)!.has(id)).length;
    console.log(`\nSambungan ${area.id} dan ${south}: ${shared} jalan`);
    return shared > 0 ? [] : [`Tidak ada jalan yang tersambung antara ${area.id} dan ${south}`];
  });
}

const landmarks = readJson<LandmarkEntry[]>('data/landmarks.json');
const { places, start } = readJson<{ places: PlaceEntry[]; start: StartEntry }>('data/places.json');
const names = new StreetNames();
const builds: AreaBuild[] = [];
const problems: string[] = [];
for (const area of AREAS) {
  const build = assembleArea({
    area,
    neighbors: neighborsOf(area),
    data: readJson<OsmData>(rawFile(area.id)),
    signalData: readIfAny(rawFile(`signals-${area.id}`)),
    shopData: readIfAny(rawFile(`shops-${area.id}`)),
    names,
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
problems.push(...checkSeams(builds), ...checkConnection(builds.map(({ graph }) => graph)));
if (problems.length > 0) {
  console.error(`\nGagal, peta tidak ditulis:\n${problems.join('\n')}`);
  process.exit(1);
}
builds.forEach(writeArea);
writeFileSync('public/map/areas.json', JSON.stringify(AREAS.map(({ id }) => id)));
