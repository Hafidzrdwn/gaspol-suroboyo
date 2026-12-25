import type { Segment } from '../sim/collide';
import { clearShare } from '../sim/raycast';
import type { PlaceKind } from '../sim/services';
import { chunkCoord, type MapPlace } from './mapFormat';
import type { CityMap } from './mapLoader';
import type { RoadHit } from './roadIndex';
import type { RoadNetwork } from './routeFinder';
import { SITE_LAYOUTS, type SiteForm } from './siteLayout';

/** SPBU atau bengkel yang sudah dapat tempat. `yaw` menghadap jalan. */
export interface Site {
  id: string;
  name: string;
  kind: PlaceKind;
  form: SiteForm;
  /** Berkas chunk yang menggambarnya. */
  chunk: string;
  x: number;
  y: number;
  yaw: number;
}

/** Dari tepi aspal sampai tepi depan petak, selebar trotoar. */
export const SITE_SETBACK_M = 2.6;
/** Bentuk terbesar dicoba dulu. */
const FORMS: Record<PlaceKind, readonly SiteForm[]> = { fuel: ['station', 'kiosk'], repair: ['workshop'] };
const SEARCH_STEP_M = 6;
const SEARCH_REACH_M = 120;
/** Selisih terbesar antara titik cari dan tengah petak yang ditemukan dari sana. */
const SEARCH_SLACK_M = 30;
/** Jalan besar dipilih walau sedikit lebih jauh, supaya mudah terlihat. */
const MINOR_ROAD_PENALTY_M = 15;
const MINOR = new Set(['service', 'living_street']);
const PROBES = [-0.5, -0.35, -0.2, 0, 0.2, 0.35, 0.5] as const;

type Pose = Pick<Site, 'form' | 'x' | 'y' | 'yaw'>;

export function fromSite({ x, y, yaw }: Pose, ahead: number, right: number): [x: number, y: number] {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return [x + c * ahead + s * right, y + s * ahead - c * right];
}

/** Benar kalau titik ada di petak atau di jalan masuknya. `margin` melebarkan semua sisinya. */
export function isInSite({ form, x, y, yaw }: Pose, px: number, py: number, margin = 0): boolean {
  const { depth, width } = SITE_LAYOUTS[form];
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const ahead = (px - x) * c + (py - y) * s;
  const right = (px - x) * s - (py - y) * c;
  return (
    ahead > -depth / 2 - margin &&
    ahead < depth / 2 + SITE_SETBACK_M + margin &&
    Math.abs(right) < width / 2 + margin
  );
}

const siteWalls = (site: Pose): Segment[] =>
  Object.values(SITE_LAYOUTS[site.form].solids).flatMap(({ u, v }) => {
    const corners = [
      [v[0], u[0]],
      [v[1], u[0]],
      [v[1], u[1]],
      [v[0], u[1]],
    ].map(([ahead, left]) => fromSite(site, ahead!, -left!));
    return corners.map(([ax, ay], i) => {
      const [bx, by] = corners[(i + 1) % corners.length]!;
      return { ax, ay, bx, by };
    });
  });

/** Petak harus tersambung ke jalan tanpa dinding dan tidak menimpa jalan lain. */
function isFree(site: Pose, { walls, roads, signals }: CityMap): boolean {
  const { depth, width } = SITE_LAYOUTS[site.form];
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

function besideRoad(form: SiteForm, hit: RoadHit, side: 1 | -1): Pose {
  const away = hit.yaw + (side * Math.PI) / 2;
  const out = hit.road.width / 2 + SITE_SETBACK_M + SITE_LAYOUTS[form].depth / 2;
  return { form, x: hit.x + Math.cos(away) * out, y: hit.y + Math.sin(away) * out, yaw: away + Math.PI };
}

/** Petak kosong terdekat di tepi jalan. Titik OSM sering jatuh di dalam gedung. */
function findSite(place: MapPlace, form: SiteForm, map: CityMap, network: RoadNetwork): Pose | null {
  let best: Pose | null = null;
  let bestScore = SEARCH_REACH_M;
  const consider = (x: number, y: number) => {
    const hit = network.hitNear(x, y);
    if (!hit || hit.distance > SEARCH_STEP_M) return;
    const penalty = MINOR.has(hit.road.cls) ? MINOR_ROAD_PENALTY_M : 0;
    for (const side of [1, -1] as const) {
      const site = besideRoad(form, hit, side);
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
    const { id, name, kind } = place;
    let pose: Pose | null = null;
    for (const form of FORMS[kind]) pose ??= findSite(place, form, map, network);
    if (!pose) continue;
    const [cx, cy] = [chunkCoord(pose.x), chunkCoord(pose.y)];
    const chunk = map.chunks.find((ref) => ref.cx === cx && ref.cy === cy);
    if (!chunk) continue;
    for (const wall of siteWalls(pose)) map.walls.insert(wall);
    sites.push({ id, name, kind, chunk: chunk.key, ...pose });
  }
  return sites;
}
