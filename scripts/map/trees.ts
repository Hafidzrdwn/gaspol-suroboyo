import type { TreeKind } from '../../src/world/treeKinds';
import { hidesBamboo } from './bambooPark';
import { hash01, insideRings, signedArea } from './geometry';
import { edgeLength, type RoadIndex } from './junctions';
import { MIN_PLANTED_M, outward, raisedEdges } from './kerbLine';
import { centerOf, type OsmData } from './osm';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import { beside, frameAlong } from './roadLine';
import type { RoadEdge } from './roads';
import { type Mix, PARK, rowOf, STREET, type TreeRow, yardRowOf } from './treeRows';
import type { FlatArea } from './water';

const TREE_OFFSET_M = 1.5;
const TREE_ROAD_GAP_M = 1.2;
const CLEAR_OF_BAMBOO_M = 46;
const PARK_ROAD_GAP_M = 1.5;
const PARK_M2_PER_TREE = 70;
const MAX_TREES_PER_PARK = 200;
const HEDGE_EVERY_M = 1.6;
const PALM_EVERY_M = 14;
const HEDGE_ROAD_GAP_M = 0.45;

function pickFrom(mix: Mix, random: number): TreeKind {
  let left = random;
  for (const [kind, share] of mix) {
    left -= share;
    if (left < 0) return kind;
  }
  return mix[0]![0];
}

function plantRow(edge: RoadEdge, row: TreeRow, salt: number, placer: PropPlacer): void {
  const length = edgeLength(edge);
  for (const side of [1, -1] as const) {
    const random = (n: number, use: number) => hash01((edge.from + side * 31 + salt) % 1e9, n * 5 + use);
    // Awalnya acak, supaya potongan jalan yang pendek tetap mendapat bagian yang adil.
    for (let n = 0, along = random(0, 4) * row.everyM; along < length; n++, along += row.everyM) {
      if (random(n, 0) > row.filled) continue;
      const shifted = Math.min(length, Math.max(0, along + (random(n, 1) - 0.5) * 2.4));
      const reach = edge.width / 2 + (row.offsetM ?? TREE_OFFSET_M);
      const at = beside(frameAlong(edge.points, shifted), 0, side * reach);
      if (hidesBamboo(at, CLEAR_OF_BAMBOO_M)) continue;
      placer.plant(pickFrom(row.mix, random(n, 2)), at, TREE_ROAD_GAP_M, undefined, row.size);
    }
  }
}

/** Deretan pohon di kedua trotoar. Jaraknya sengaja tidak persis sama. */
export function addStreetTrees(edge: RoadEdge, placer: PropPlacer): void {
  const row = rowOf(edge);
  if (row) plantRow(edge, row, 0, placer);
}

/** Pohon halaman di balik pagar. Bersama baris trotoar, tajuknya menutup langit di kedua sisi. */
export function addYardTrees(edge: RoadEdge, placer: PropPlacer): void {
  const row = yardRowOf(edge);
  if (row) plantRow(edge, row, 977, placer);
}

/** Pagar tanaman dan palem di tengah median yang cukup lebar. */
export function addMedianPlants(edge: RoadEdge, roads: RoadIndex, placer: PropPlacer): void {
  for (const run of ([1, -1] as const).flatMap((side) => raisedEdges(edge, side, roads))) {
    for (let i = 1; i < run.length; i++) {
      const [a, b] = [run[i - 1]!, run[i]!];
      if (!a.isMedian || Math.min(a.reach, b.reach) < MIN_PLANTED_M) continue;
      const [from, to] = [outward(a, a.reach), outward(b, b.reach)];
      const yaw = Math.atan2(to[1] - from[1], to[0] - from[0]);
      const first = Math.ceil(a.along / HEDGE_EVERY_M);
      for (let n = first; n * HEDGE_EVERY_M < b.along; n++) {
        const share = (n * HEDGE_EVERY_M - a.along) / (b.along - a.along);
        const at: Point = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
        const isPalm = n % Math.round(PALM_EVERY_M / HEDGE_EVERY_M) === 0;
        placer.plant(isPalm ? 'palm' : 'shrub', at, HEDGE_ROAD_GAP_M, yaw);
      }
    }
  }
}

/** Pohon yang memang tercatat di OpenStreetMap. */
export function addTaggedTrees({ elements }: OsmData, placer: PropPlacer): void {
  for (const element of elements) {
    const at = element.tags?.natural === 'tree' ? centerOf(element) : null;
    if (at) placer.plant(pickFrom(STREET.mix, hash01(element.id % 1e9, 1)), at, 0.5);
  }
}

export function addParkTrees({ rings, rect }: FlatArea, salt: number, placer: PropPlacer): void {
  const area = Math.abs(signedArea(rings[0]!));
  const [width, height] = [rect.maxX - rect.minX, rect.maxY - rect.minY];
  const wanted = Math.min(MAX_TREES_PER_PARK, area / PARK_M2_PER_TREE);
  // Titik acak disebar di kotak pembungkus, jadi jumlahnya dinaikkan sebesar porsi kotak yang kosong.
  for (let i = 0; i < (wanted * width * height) / area; i++) {
    const p: Point = [rect.minX + hash01(i, salt) * width, rect.minY + hash01(i, salt + 7919) * height];
    if (insideRings(p, rings)) placer.plant(pickFrom(PARK, hash01(i, salt + 3)), p, PARK_ROAD_GAP_M);
  }
}
