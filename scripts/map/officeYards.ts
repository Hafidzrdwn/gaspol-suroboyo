import { aspectOf } from '../../src/world/signArt';
import type { ChunkMeshes } from './chunkMeshes';
import { calmBoards } from './districts';
import { hash01 } from './geometry';
import type { PropPlacer } from './propPlacer';
import { beside } from './roadLine';
import type { Front } from './signHanger';
import type { Variety } from './variety';

const MIN_FRONT_M = 13;
/** Papan nama bertumpuk di halaman, tegak lurus jalan supaya terbaca pengendara. */
const PYLON = {
  outM: 2.9,
  fromEndM: 2.2,
  width: 1.7,
  height: 5.4,
  lowM: 2.1,
  boards: 6,
  stepM: 0.52,
  roadGapM: 0.8,
  poleScale: 0.35,
} as const;
/** Pagar tanaman pendek di depan gedung, terputus di pintu masuk. */
const HEDGE = { outM: 1.25, everyM: 1.6, doorM: 4.5, roadGapM: 0.8 } as const;

function addPylon(out: ChunkMeshes, front: Front, along: number, placer: PropPlacer, names: Variety): void {
  const heading = front.yaw + Math.PI / 2;
  const at = beside({ at: front.a, heading }, along, -PYLON.outM);
  const { width, height, boards } = PYLON;
  const ends = [-width / 2, width / 2].map((v) => beside({ at, heading: front.yaw }, v, 0));
  if (!ends.every((end) => placer.canStand(end, PYLON.roadGapM, 0.5))) return;
  for (const end of ends) placer.stand('signPole', 0, end, front.yaw, PYLON.poleScale);
  placer.keepInSight(at);
  const [x, y] = at;
  const z = PYLON.lowM + (height - PYLON.lowM) / 2;
  const frame = { x, y, width, poleAside: 1 };
  out.addSign({ ...frame, z, yaw: heading, height: height - PYLON.lowM, art: 0, mount: 'pylon' });
  for (let n = 0; n < boards; n++) {
    const art = names.pick(calmBoards('boulevard'), [x, y + n * 0.01], front.seed + n * 37);
    const board = { ...frame, z: height - 0.4 - n * PYLON.stepM, height: width / aspectOf('shop'), art };
    for (const yaw of [heading, heading + Math.PI]) out.addSign({ ...board, yaw, mount: 'flat' });
  }
}

/** Papan nama penyewa dan pagar tanaman di halaman gedung kantor. */
export function addOfficeYard(out: ChunkMeshes, front: Front, placer: PropPlacer, names: Variety): void {
  const { a, length, seed } = front;
  if (length < MIN_FRONT_M) return;
  const heading = front.yaw + Math.PI / 2;
  const isAtEnd = hash01(seed, 71) < 0.5;
  addPylon(out, front, isAtEnd ? length - PYLON.fromEndM : PYLON.fromEndM, placer, names);
  for (let along = HEDGE.everyM / 2; along < length; along += HEDGE.everyM) {
    if (Math.abs(along - length / 2) < HEDGE.doorM) continue;
    const at = beside({ at: a, heading }, along, -HEDGE.outM);
    placer.plant('shrub', at, HEDGE.roadGapM, heading);
  }
}
