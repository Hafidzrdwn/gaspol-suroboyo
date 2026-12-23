import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { AREAS, type Area } from './areas';
import { growBounds } from './project';

const ENDPOINT = 'https://overpass-api.de/api/interpreter';
const MARGIN_M = 60;
const FILTERS = `
  way["highway"];
  way["building"];
  relation["building"]["type"="multipolygon"];
  way["natural"="water"];
  relation["natural"="water"];
  way["waterway"];
  way["railway"="rail"];
  way["leisure"~"^(park|garden|pitch)$"];
  way["landuse"~"^(grass|cemetery|recreation_ground)$"];
  nwr["amenity"="fuel"];
  nwr["shop"~"^(car_repair|motorcycle_repair)$"];
  node["natural"="tree"];
  nwr["tourism"]["name"];
  nwr["historic"]["name"];`;

function buildQuery({ bounds }: Area): string {
  const { south, west, north, east } = growBounds(bounds, MARGIN_M);
  const bbox = [south, west, north, east].map((degrees) => degrees.toFixed(6)).join(',');
  return `[out:json][timeout:120][bbox:${bbox}];\n(${FILTERS}\n);\nout body geom;`;
}

function userAgent(): string {
  const contact = process.env.OSM_CONTACT_EMAIL;
  return contact ? `GaspolSuroboyo/1.0 (${contact})` : 'GaspolSuroboyo/1.0';
}

function explainManualWay(status: number, area: Area, file: string): never {
  const reason =
    status >= 500
      ? `Server Overpass sedang bermasalah (status ${status}). Coba lagi beberapa menit lagi, atau pakai cara manual:`
      : `Overpass menolak dengan status ${status}. Jangan diulang terus, pakai cara manual:`;
  console.error(`${reason}
1. Buka https://overpass-turbo.eu dan tempel query di bawah.
2. Jalankan, pilih Export, lalu unduh data mentah OSM.
3. Simpan sebagai ${file}, lalu jalankan npm run map:build.

${buildQuery(area)}`);
  process.exit(1);
}

async function fetchArea(area: Area, force: boolean): Promise<void> {
  const file = `data/raw/${area.id}.json`;
  if (existsSync(file) && !force) {
    console.log(`${file} sudah ada, dilewati. Pakai --force untuk mengambil ulang.`);
    return;
  }
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'User-Agent': userAgent() },
    body: new URLSearchParams({ data: buildQuery(area) }),
  });
  if (!response.ok) explainManualWay(response.status, area, file);
  const text = await response.text();
  const { elements } = JSON.parse(text) as { elements: unknown[] };
  if (elements.length === 0) throw new Error(`Overpass mengirim data kosong untuk ${area.id}`);
  writeFileSync(file, text);
  console.log(`${file}: ${elements.length} objek, ${(text.length / 1e6).toFixed(1)} MB`);
}

mkdirSync('data/raw', { recursive: true });
for (const area of AREAS) await fetchArea(area, process.argv.includes('--force'));
