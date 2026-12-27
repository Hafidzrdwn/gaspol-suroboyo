import type { Place, TownKind } from './places';
import type { Road } from './roadIndex';

/** Yang bisa dipilih di peta: tempat atau jalan. */
type Told = 'id' | 'name' | 'also' | 'isLandmark' | 'road' | 'x' | 'y' | 'doorX' | 'doorY';
export interface Goal extends Pick<Place, Told> {
  kind: TownKind | 'street';
}

type From = { x: number; y: number };

/** Kata sehari-hari untuk tiap jenis. */
const KIND_WORDS: Record<Goal['kind'], string> = {
  landmark: 'landmark',
  monument: 'monumen',
  museum: 'museum',
  mall: 'mal mall plaza',
  market: 'pasar',
  hotel: 'hotel penginapan',
  food: 'makan resto restoran warung',
  cafe: 'kafe cafe kopi warkop',
  shop: 'toko',
  minimart: 'minimarket',
  bank: 'bank atm',
  office: 'kantor gedung',
  government: 'kantor pemerintah dinas',
  mosque: 'masjid musala',
  church: 'gereja',
  temple: 'vihara kelenteng',
  school: 'sekolah',
  health: 'kesehatan',
  park: 'taman',
  cemetery: 'makam',
  station: 'stasiun kereta',
  fuel: 'spbu pom bensin',
  repair: 'bengkel servis',
  street: 'jalan',
};

/** Makin kecil makin cocok. Salah ketik hanya dipakai kalau tidak ada yang lebih baik. */
const FIT = { whole: 0, start: 1, middle: 2, street: 3, slipWhole: 4, slip: 5, none: 6 } as const;
const SLIP_FROM_LETTERS = 4;
const MAX_RESULTS = 30;

/** Singkatan dan ejaan lama, supaya Rachmat ketemu lewat Rahmat dan Kayoon lewat Kayun. */
const SPELLINGS: ReadonlyArray<[RegExp, string]> = [
  [/\bjln?\b/g, 'jalan'],
  [/\brumah sakit\b/g, 'rs'],
  [/\brumah makan\b/g, 'makan'],
  [/ch(?=m)/g, 'h'],
  [/oe|oo/g, 'u'],
  [/dj/g, 'j'],
  [/tj/g, 'c'],
];
/** Yang biasanya tidak disebut saat menyebut nama jalan. */
const STREET_TITLE = /^Jalan (Jenderal |Panglima Besar |Profesor Doktor |Kombes Polisi )?/;

function plain(text: string): string {
  const letters = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\p{M}'’.]/gu, '')
    .replace(/[^a-z0-9]+/g, ' ');
  return SPELLINGS.reduce((spelled, [from, to]) => spelled.replace(from, to), letters).trim();
}

/** Awal `word` sama dengan `typed`, dengan satu huruf kurang, lebih, keliru, atau tertukar. */
function isSlip(typed: string, word: string): boolean {
  let same = 0;
  while (same < typed.length && typed[same] === word[same]) same++;
  const [rest, near] = [typed.slice(same), word.slice(same)];
  const isSwapped = rest.length > 1 && rest[0] === near[1] && rest[1] === near[0];
  return (
    near.startsWith(rest.slice(1)) ||
    near.slice(1).startsWith(rest) ||
    near.slice(1).startsWith(rest.slice(1)) ||
    (isSwapped && near.slice(2).startsWith(rest.slice(2)))
  );
}

interface Entry {
  goal: Goal;
  titles: string[];
  words: string[];
  kind: string[];
  street: string[];
}

function entryOf(goal: Goal): Entry {
  const titles = [goal.name, ...goal.also].map(plain);
  const words = titles.flatMap((title) => title.split(' '));
  const kind = KIND_WORDS[goal.kind].split(' ');
  if (goal.isLandmark) kind.push('landmark');
  return { goal, titles, words, kind, street: plain(goal.road).split(' ') };
}

function wordFit(typed: string, { titles, words, kind, street }: Entry): number {
  const isStart = (word: string) => word.startsWith(typed);
  if (words.some(isStart) || kind.some(isStart)) return FIT.start;
  if (titles.some((title) => title.includes(typed))) return FIT.middle;
  if (street.some(isStart)) return FIT.street;
  const canSlip = typed.length >= SLIP_FROM_LETTERS;
  return canSlip && [...words, ...kind].some((word) => isSlip(typed, word)) ? FIT.slip : FIT.none;
}

function fitOf(query: string, typed: readonly string[], entry: Entry): number {
  if (entry.titles.includes(query) || typed.every((word) => entry.kind.includes(word))) return FIT.whole;
  const fit = Math.max(...typed.map((word) => wordFit(word, entry)));
  if (fit !== FIT.slip) return fit;
  const isWhole = entry.titles.some(
    (title) => Math.abs(title.length - query.length) <= 1 && isSlip(query, title),
  );
  return isWhole ? FIT.slipWhole : fit;
}

/** Ujung rutenya: tepi jalan di depan tempatnya. */
export const doorOf = ({ name, doorX, doorY }: Goal) => ({ name, x: doorX, y: doorY });

export const distanceTo = ({ x, y }: Goal, from: From) => Math.hypot(x - from.x, y - from.y);

export class PlaceSearch {
  private readonly entries: Entry[];

  constructor(goals: readonly Goal[]) {
    this.entries = goals.map(entryOf);
  }

  /** Cocok di awal kata lebih dulu, lalu di tengah kata, lalu yang terdekat. */
  find(text: string, from: From): Goal[] {
    const query = plain(text);
    if (!query) return [];
    const typed = query.split(' ');
    const found = this.entries
      .map((entry) => ({ goal: entry.goal, fit: fitOf(query, typed, entry) }))
      .filter(({ fit }) => fit < FIT.none);
    const hasExact = found.some(({ fit }) => fit < FIT.slipWhole);
    return found
      .filter(({ fit }) => !hasExact || fit < FIT.slipWhole)
      .sort((a, b) => a.fit - b.fit || distanceTo(a.goal, from) - distanceTo(b.goal, from))
      .slice(0, MAX_RESULTS)
      .map(({ goal }) => goal);
  }

  /** Semua yang terpilih, dari yang terdekat. */
  pick(isWanted: (goal: Goal) => boolean, from: From): Goal[] {
    return this.entries
      .map(({ goal }) => goal)
      .filter(isWanted)
      .sort((a, b) => distanceTo(a, from) - distanceTo(b, from));
  }
}

/** Satu tujuan untuk tiap nama jalan, di potongan yang paling dekat ke tengahnya. */
export function streetsIn(roads: ReadonlyArray<Pick<Road, 'name' | 'points'>>): Goal[] {
  const middles = new Map<string, Array<{ x: number; y: number }>>();
  for (const { name, points } of roads) {
    if (!name) continue;
    const half = Math.floor(points.length / 4) * 2;
    const at = { x: points[half]!, y: points[half + 1]! };
    const known = middles.get(name);
    if (known) known.push(at);
    else middles.set(name, [at]);
  }
  return [...middles].map(([name, all]) => {
    const mean = (key: 'x' | 'y') => all.reduce((sum, at) => sum + at[key], 0) / all.length;
    const [x, y] = [mean('x'), mean('y')];
    const middle = all.reduce((a, b) =>
      Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a,
    );
    const at = { x: middle.x, y: middle.y, doorX: middle.x, doorY: middle.y };
    return {
      id: `street:${name}`,
      name,
      also: [name.replace(STREET_TITLE, '')],
      kind: 'street',
      isLandmark: false,
      road: '',
      ...at,
    };
  });
}
