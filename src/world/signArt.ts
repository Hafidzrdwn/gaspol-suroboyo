import ads from '../../data/ads.json';
import chains from '../../data/chains.json';
import shops from '../../data/shops.json';

/** Bagian papan penunjuk arah dan bohlam hias. Urutannya tersimpan di data peta. */
export const BOARD_PARTS = [
  'straight',
  'left',
  'right',
  'guideBoard',
  'bulb',
  'ledRose',
  'ledViolet',
  'ledSky',
  'ledGold',
  'ledMint',
] as const;
export type BoardPart = (typeof BOARD_PARTS)[number];

export const SHOPS = shops;
export const BANNERS = ads.banners;
export const MENUS = ads.menus;
export const BILLBOARDS = ads.billboards;
export const POSTERS = ads.posters;
/** Tulisan di atas gapura gang. */
export const GATES = ads.gates;
/** Potongan foto dinding asli. */
export const MURALS = ads.murals;
/** Papan waralaba, potongan kecil yang bisa diulang, dan totem di tepi jalan. */
export const LOGOS = chains.logos;
export const CHIPS = chains.chips;
export const TOTEMS = chains.totems;

const ATLAS_WIDTH = 2048;

interface Sheet {
  count: number;
  cellW: number;
  cellH: number;
}

/** Tiap kelompok menempati baris-baris berurutan dari atas. Nama jalan paling akhir karena jumlahnya ikut peta. */
const SHEETS = {
  board: { count: BOARD_PARTS.length, cellW: 128, cellH: 128 },
  shop: { count: SHOPS.length, cellW: 408, cellH: 102 },
  banner: { count: BANNERS.length, cellW: 512, cellH: 96 },
  menu: { count: MENUS.length, cellW: 340, cellH: 255 },
  billboard: { count: BILLBOARDS.length, cellW: 256, cellH: 384 },
  poster: { count: POSTERS.length, cellW: 128, cellH: 176 },
  mural: { count: MURALS.length, cellW: 341, cellH: 128 },
  gate: { count: GATES.length, cellW: 256, cellH: 64 },
  logo: { count: LOGOS.length, cellW: 512, cellH: 128 },
  chip: { count: CHIPS.length, cellW: 128, cellH: 128 },
  totem: { count: TOTEMS.length, cellW: 160, cellH: 320 },
  wide: { count: BILLBOARDS.length, cellW: 408, cellH: 204 },
  street: { count: 50, cellW: 204, cellH: 48 },
} as const satisfies Record<string, Sheet>;
export type ArtGroup = keyof typeof SHEETS;

const GROUPS = Object.keys(SHEETS) as ArtGroup[];
const columnsOf = ({ cellW }: Sheet) => Math.floor(ATLAS_WIDTH / cellW);

const STARTS = new Map<ArtGroup, { art: number; y: number }>();
let art = 0;
let y = 0;
for (const group of GROUPS) {
  STARTS.set(group, { art, y });
  art += SHEETS[group].count;
  y += Math.ceil(SHEETS[group].count / columnsOf(SHEETS[group])) * SHEETS[group].cellH;
}
/** Ukuran lembar gambar bersama untuk semua papan, dalam piksel. */
export const ATLAS = { width: ATLAS_WIDTH, height: y } as const;

export const MAX_STREETS = SHEETS.street.count;
export const aspectOf = (group: ArtGroup) => SHEETS[group].cellW / SHEETS[group].cellH;
/** Nomor gambar yang disimpan di peta. */
export const artOf = (group: ArtGroup, n: number) => STARTS.get(group)!.art + n;
export const boardArt = (part: BoardPart) => artOf('board', BOARD_PARTS.indexOf(part));
export const groupOf = (picture: number): ArtGroup =>
  GROUPS.findLast((group) => picture >= STARTS.get(group)!.art)!;

export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function cellOf(picture: number): Cell {
  const group = groupOf(picture);
  const { cellW, cellH } = SHEETS[group];
  const start = STARTS.get(group)!;
  const n = picture - start.art;
  const columns = columnsOf(SHEETS[group]);
  return { x: (n % columns) * cellW, y: start.y + Math.floor(n / columns) * cellH, w: cellW, h: cellH };
}

const cellNamed = (group: ArtGroup, items: ReadonlyArray<{ id: string }>) => (id: string) =>
  cellOf(
    artOf(
      group,
      items.findIndex((item) => item.id === id),
    ),
  );
export const logoCell = cellNamed('logo', LOGOS);
export const chipCell = cellNamed('chip', CHIPS);
export const totemCell = cellNamed('totem', TOTEMS);
/** Lis hanya berubah ke atas, jadi cukup bagian tengahnya supaya warna gambar sebelah tidak merembes. */
export function stripCell(id: string): Cell {
  const { x, w, ...cell } = chipCell(id);
  return { ...cell, x: x + w / 4, w: w / 2 };
}
