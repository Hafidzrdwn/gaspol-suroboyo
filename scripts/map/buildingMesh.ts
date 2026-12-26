import { packStyle, SEEDS } from '../../src/world/facades';
import type { BuildingStyle } from './buildingStyles';
import type { Building } from './buildings';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import { distance, hash01 } from './geometry';
import { LEVEL_M } from './palette';
import { addRoof, anchorOf, outward } from './roofs';

const DM_PER_M = 10;
const UINT16_MAX = 65535;

/** Dinding tiap sisi, lalu atapnya. Ornamen dibuat saat game berjalan dari data ini. */
export function addBuilding(
  out: ChunkMeshes,
  building: Building,
  { kind, wall, sides, district }: BuildingStyle,
): void {
  const anchor = anchorOf(building);
  const seed = Math.floor(hash01(building.seed, 3) * SEEDS);
  building.rings.forEach((ring, r) => {
    let along = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const next = along + distance(a, b) * DM_PER_M;
      const vertices: Vec3[] = [
        [...a, LEVEL_M.ground],
        [...b, LEVEL_M.ground],
        [...b, building.height],
        [...a, building.height],
      ];
      const facade = {
        along: [along, next, next, along].map((dm) => Math.min(UINT16_MAX, dm)),
        style: packStyle({ kind, side: sides[r]![i]!, seed }),
      };
      const normal = outward(a, b);
      out.addFace(anchor, { layer: 'building', vertices, index: QUAD_INDEX, normal, tint: wall, facade });
      along = next;
    });
  });
  addRoof(out, building, { kind, wall, packed: packStyle({ kind, side: 'side', seed }), district });
}
