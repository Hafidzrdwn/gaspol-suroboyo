import type { Segment } from '../sim/collide';
import { clearShare } from '../sim/raycast';
import type { PlaceKind } from '../sim/services';
import type { MapPlace } from './mapFormat';
import type { CityMap } from './mapLoader';
import type { RoadHit } from './roadIndex';
import type { RoadNetwork } from './routeFinder';

/** SPBU atau bengkel yang sudah dapat tempat. `yaw` menghadap jalan. */
export interface Site {
  id: string;
  name: string;
  kind: PlaceKind;
  x: number;
  y: number;
  yaw: number;
}

/** `depth` tegak lurus jalan, `width` sejajar jalan. */
export const SITE_SIZE: Record<PlaceKind, { depth: number; width: number }> = {
  fuel: { depth: 9, width: 13 },
  repair: { depth: 8, width: 9 },
};
/** Dari tepi aspal sampai tepi depan petak, selebar trotoar. */
export const SITE_SETBACK_M = 2.6;
/** Dinding padat: x ke arah jalan, z ke kanan, dalam meter dari tengah petak. */
const SOLID: Record<PlaceKind, ReadonlyArray<readonly [ax: number, az: number, bx: number, bz: number]>> = {
  fuel: [
    [0.45, -2.5, 0.45, 2.5],
    [-0.45, -2.5, -0.45, 2.5],
    [-0.45, -2.5, 0.45, -2.5],
    [-0.45, 2.5, 0.45, 2.5],
  ],
  repair: [
    [-3.9, -4.2, -3.9, 4.2],
    [-3.9, -4.2, -0.4, -4.2],
    [-3.9, 4.2, -0.4, 4.2],
  ],
};
const SEARCH_STEP_M = 6;
const SEARCH_REACH_M = 120;
/** Selisih terbesar antara titik cari dan tengah petak yang ditemukan dari sana. */
const SEARCH_SLACK_M = 30;
/** Jalan besar dipilih walau sedikit lebih jauh, supaya mudah terlihat. */
const MINOR_ROAD_PENALTY_M = 15;
const MINOR = new Set(['service', 'living_street']);
const PROBES = [-0.5, -0.25, 0, 0.25, 0.5] as const;

export function fromSite({ x, y, yaw }: Site, ahead: number, right: number): [x: number, y: number] {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return [x + c * ahead + s * right, y + s * ahead - c * right];
}

/** Benar kalau titik ada di petak atau di jalan masuknya. `margin` melebarkan semua sisinya. */
export function isInSite({ kind, x, y, yaw }: Site, px: number, py: number, margin = 0): boolean {
  const { depth, width } = SITE_SIZE[kind];
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const ahead = (px - x) * c + (py - y) * s;
  const right = (px - x) * s - (py - y) * c;
  return (
    ahead > -depth / 2 - margin &&
    ahead < depth / 2 + SITE_SETBACK_M + margin &&
    Math.abs(right) < width / 2 + margin
  );
}

const siteWalls = (site: Site): Segment[] =>
  SOLID[site.kind].map(([aAhead, aRight, bAhead, bRight]) => {
    const [[ax, ay], [bx, by]] = [fromSite(site, aAhead, aRight), fromSite(site, bAhead, bRight)];
    return { ax, ay, bx, by };
  });

/** Petak harus tersambung ke jalan tanpa dinding dan tidak menimpa jalan lain. */
function isFree(site: Site, { walls, roads, signals }: CityMap): boolean {
  const { depth, width } = SITE_SIZE[site.kind];
  const isOpen = (from: [number, number], to: [number, number]) => clearShare(walls, ...from, ...to) === 1;
  const front = depth / 2 + SITE_SETBACK_M + 1;
  if (signals.some(({ x, y }) => isInSite(site, x, y, 1))) return false;
  return (
    PROBES.every((share) => {
      const across = fromSite(site, share * depth, width / 2);
      return (
        isOpen(fromSite(site, front, share * width), fromSite(site, -depth / 2, share * width)) &&
        isOpen(fromSite(site, share * depth, -width / 2), across)
      );
    }) &&
    PROBES.every((along) =>
      PROBES.every((deep) => {
        const [x, y] = fromSite(site, deep * depth, along * width);
        return (roads.nearest(x, y)?.clearance ?? 0) > 1;
      }),
    )
  );
}

function besideRoad({ id, name, kind }: MapPlace, hit: RoadHit, side: 1 | -1): Site {
  const away = hit.yaw + (side * Math.PI) / 2;
  const out = hit.road.width / 2 + SITE_SETBACK_M + SITE_SIZE[kind].depth / 2;
  return {
    id,
    name,
    kind,
    x: hit.x + Math.cos(away) * out,
    y: hit.y + Math.sin(away) * out,
    yaw: away + Math.PI,
  };
}

/** Petak kosong terdekat di tepi jalan. Titik OSM sering jatuh di dalam gedung. */
function findSite(place: MapPlace, map: CityMap, network: RoadNetwork): Site | null {
  let best: Site | null = null;
  let bestScore = SEARCH_REACH_M;
  const consider = (x: number, y: number) => {
    const hit = network.hitNear(x, y);
    if (!hit || hit.distance > SEARCH_STEP_M) return;
    const penalty = MINOR.has(hit.road.cls) ? MINOR_ROAD_PENALTY_M : 0;
    for (const side of [1, -1] as const) {
      const site = besideRoad(place, hit, side);
      const score = Math.hypot(site.x - place.x, site.y - place.y) + penalty;
      if (score < bestScore && isFree(site, map)) [best, bestScore] = [site, score];
    }
  };
  for (let ring = 0; ring - SEARCH_SLACK_M < bestScore; ring += SEARCH_STEP_M) {
    for (let i = -ring; i <= ring; i += SEARCH_STEP_M) {
      const step = Math.abs(i) === ring ? SEARCH_STEP_M : 2 * ring;
      for (let j = -ring; j <= ring; j += step) consider(place.x + i, place.y + j);
    }
  }
  return best;
}

/** Menempatkan semua SPBU dan bengkel, lalu memasang dindingnya di peta. */
export function placeSites(map: CityMap, network: RoadNetwork): Site[] {
  const sites: Site[] = [];
  for (const place of map.manifests.flatMap(({ places }) => places)) {
    const site = findSite(place, map, network);
    if (!site) continue;
    for (const wall of siteWalls(site)) map.walls.insert(wall);
    sites.push(site);
  }
  return sites;
}
