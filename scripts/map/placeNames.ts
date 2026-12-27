import { readFileSync } from 'node:fs';
import type { PlaceRank, TownKind } from '../../src/world/places';

/** Koreksi untuk nama di OSM yang usang, salah ketik, atau jarang disebut orang. */
export interface NameFix {
  /** Pola nama lengkap, tidak peka huruf besar, atau `id` landmark. */
  match: string;
  name?: string;
  also?: string[];
  short?: string;
  kind?: TownKind;
  rank?: PlaceRank;
  topM?: number;
  /** Jalan di alamatnya, kalau yang terdekat bukan jalan masuknya. */
  road?: string;
}

interface NameBook {
  hide: string[];
  fix: NameFix[];
}

const SHORT_CHARS = 24;
const whole = (pattern: string) => new RegExp(`^(?:${pattern})$`, 'i');

const book = JSON.parse(readFileSync('data/place-names.json', 'utf8')) as NameBook;
const hidden = book.hide.map(whole);
const fixes = book.fix.map((fix) => ({ fix, pattern: whole(fix.match) }));

export const isHidden = (name: string) => hidden.some((pattern) => pattern.test(name));

export const fixFor = (name: string): NameFix | undefined =>
  fixes.find(({ pattern }) => pattern.test(name))?.fix;

/** Tanpa keterangan dalam kurung dan nama kota, lalu dipotong di batas kata. */
export function shortNameOf(name: string): string {
  const core = name.replace(/\s*[(@,].*$/, '').replace(/ (kota )?surabaya$/i, '') || name;
  if (core.length <= SHORT_CHARS) return core;
  const cut = core.slice(0, SHORT_CHARS + 1);
  return `${cut.slice(0, Math.max(8, cut.lastIndexOf(' '))).replace(/[\s&-]+$/, '')}…`;
}

/** Bentuk untuk mencari nama kembar: "Four Points by Sheraton Surabaya" sama dengan "Four Points by Sheraton". */
export const twinKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\b(surabaya|hotel|the|pt|cv|tbk|kantor|gedung)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
