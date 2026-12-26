import { artOf, aspectOf, SHOPS } from '../../src/world/signArt';
import type { ChunkMeshes } from './chunkMeshes';
import type { Row } from './furnitureRows';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside } from './roadLine';

/** Jalan masuk Pasar Bunga Kayoon di tepi trotoar sisi sungai. Titik pasarnya dari OSM. */
export const MARKET_GATE = { at: [718.5, -1026.8], yaw: 2.306, clearM: 8.5 } as const;
const BOARD = { width: 5.2, low: 2.75, roadGapM: 1.6, postScale: 0.2 } as const;

const BEFORE_KIOSK = { gapM: 2.35, wallM: 0.5, nearWallM: 2.6 } as const;
/** Trotoar Kayoon: papan ucapan dan lapak di muka kios, pot dan motor di tepi jalan. */
export const FLOWER_ROWS: readonly Row[] = [
  { kind: 'flowerBoard', forms: [0, 1, 2], everyM: 14, chance: 0.8, ...BEFORE_KIOSK },
  { kind: 'flowerStall', forms: [0, 1, 2, 0, 1, 3], everyM: 2.15, chance: 0.86, ...BEFORE_KIOSK },
  {
    kind: 'parkedBike',
    forms: [0, 1, 2, 3],
    everyM: 23,
    chance: 0.6,
    gapM: 0.9,
    wallM: 0.6,
    count: [2, 4],
    stepM: 0.8,
    turn: Math.PI + 0.3,
  },
  { kind: 'becak', forms: [0, 1], everyM: 90, chance: 0.5, gapM: 0.85, wallM: 0.7, turn: Math.PI / 2 },
  { kind: 'planter', forms: [6, 7, 2, 7, 6, 0], everyM: 3.1, chance: 0.5, gapM: 0.5, wallM: 0.24 },
];

/** Papan hijau bertiang dua di mulut pasar. */
export function addMarketBoard(out: ChunkMeshes, placer: PropPlacer): void {
  const { at, yaw } = MARKET_GATE;
  const [x, y] = beside({ at: [...at] as Point, heading: yaw }, -BOARD.roadGapM, 0);
  const ends = [-1, 1].map((side) => beside({ at: [x, y], heading: yaw }, 0, (side * BOARD.width) / 2));
  if (!ends.every((end) => placer.canStand(end, BOARD.roadGapM - 0.6))) return;
  for (const end of ends) placer.stand('signPole', 0, end, yaw, BOARD.postScale);
  const art = artOf(
    'shop',
    SHOPS.findIndex(({ trade }) => trade === 'market'),
  );
  const height = BOARD.width / aspectOf('shop');
  const z = BOARD.low + height / 2;
  out.addSign({ x, y, z, yaw, width: BOARD.width, height, art, mount: 'banner', poleAside: 0 });
}
