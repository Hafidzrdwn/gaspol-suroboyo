import { hash01 } from './geometry';
import { edgeLength } from './junctions';
import { kerbSpot } from './kerbside';
import type { PropPlacer } from './propPlacer';
import type { RoadEdge } from './roads';

const PIECE_M = 1.6;
/** Bentuk `fence`: 3 jeruji putih berperdu, 4 bilah kayu hijau toska, 5 tembok pendek berjeruji. */
const FORMS = [3, 4, 5, 5, 3] as const;
const FENCE = { behindM: 0.42, wallM: 0.95, lotPieces: 4, share: 0.55, clearOfEndM: 3 } as const;

/** Pagar rumah di tepi gang, selama di baliknya masih ada halaman. Satu ruas tiap persil jadi pintunya. */
export function addGangFences(edge: RoadEdge, placer: PropPlacer): void {
  if (edge.cls !== 'living_street') return;
  const pieces = Math.floor((edgeLength(edge) - FENCE.clearOfEndM) / PIECE_M);
  for (const side of [1, -1] as const)
    for (let n = Math.ceil(FENCE.clearOfEndM / PIECE_M); n < pieces; n++) {
      const lot = Math.floor(n / FENCE.lotPieces);
      const random = (salt: number) => hash01((edge.wayId + edge.from + side * 13 + lot * 101) % 1e9, salt);
      const gate = Math.floor(random(501) * FENCE.lotPieces);
      if (random(502) > FENCE.share || n % FENCE.lotPieces === gate) continue;
      const { p, heading } = kerbSpot(edge, n * PIECE_M, side, FENCE.behindM);
      if (!placer.canStand(p, FENCE.behindM - 0.1, FENCE.wallM, 'fence')) continue;
      placer.stand('fence', FORMS[Math.floor(random(503) * FORMS.length)]!, p, heading);
    }
}
