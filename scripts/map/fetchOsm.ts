import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { AREAS, type Area } from './areas';
import { growBounds } from './project';

const ENDPOINT = 'https://overpass-api.de/api/interpreter';
const MARGIN_M = 60;
const CITY = `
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
/** Diambil terpisah supaya data kota yang sudah ada tidak perlu diunduh ulang. */
const SIGNALS = `
  node["highway"~"^(traffic_signals|crossing)$"];`;
/** Tempat usaha menentukan jenis papan toko di tiap gedung. Namanya tidak dipakai. */
const SHOPS = `
  nwr["shop"];
  nwr["office"];
  nwr["amenity"~"^(restaurant|fast_food|cafe|food_court|bank|pharmacy|clinic|dentist|school|place_of_worship)$"];
  nwr["tourism"~"^(hotel|guest_house|hostel)$"];`;

function buildQuery({ bounds }: Area, filters: string): string {
  const { south, west, north, east } = growBounds(bounds, MARGIN_M);
  const bbox = [south, west, north, east].map((degrees) => degrees.toFixed(6)).join(',');
  return `[out:json][timeout:120][bbox:${bbox}];\n(${filters}\n);\nout body geom;`;
}

function userAgent(): string {
  const contact = process.env.OSM_CONTACT_EMAIL;
  return contact ? `osm-map-fetch/1.0 (${contact})` : 'osm-map-fetch/1.0';
}

function explainManualWay(status: number, query: string, file: string): never {
  const reason =
    status >= 500
      ? `Server Overpass sedang bermasalah (status ${status}). Coba lagi beberapa menit lagi, atau pakai cara manual:`
      : `Overpass menolak dengan status ${status}. Jangan diulang terus, pakai cara manual:`;
  console.error(`${reason}
1. Buka https://overpass-turbo.eu dan tempel query di bawah.
2. Jalankan, pilih Export, lalu unduh data mentah OSM.
3. Simpan sebagai ${file}, lalu jalankan npm run map:build.

${query}`);
  process.exit(1);
}

async function download(file: string, query: string, force: boolean): Promise<void> {
  if (existsSync(file) && !force) {
    console.log(`${file} sudah ada, dilewati. Pakai --force untuk mengambil ulang.`);
    return;
  }
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'User-Agent': userAgent() },
    body: new URLSearchParams({ data: query }),
  });
  if (!response.ok) explainManualWay(response.status, query, file);
  const text = await response.text();
  const { elements } = JSON.parse(text) as { elements: unknown[] };
  if (elements.length === 0) throw new Error(`Overpass mengirim data kosong untuk ${file}`);
  writeFileSync(file, text);
  console.log(`${file}: ${elements.length} objek, ${(text.length / 1e6).toFixed(1)} MB`);
}

mkdirSync('data/raw', { recursive: true });
const force = process.argv.includes('--force');
for (const area of AREAS) {
  await download(`data/raw/${area.id}.json`, buildQuery(area, CITY), force);
  await download(`data/raw/signals-${area.id}.json`, buildQuery(area, SIGNALS), force);
  await download(`data/raw/shops-${area.id}.json`, buildQuery(area, SHOPS), force);
}
