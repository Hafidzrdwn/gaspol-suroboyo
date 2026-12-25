import type { DecodedChunk, DecodedMesh } from '../../world/decodeChunk';
import { packStyle, type WallStyle } from '../../world/facades';
import { fromSite, type Site } from '../../world/placeSites';
import { type Plot, STATION } from '../../world/siteLayout';

const FLOOR_CM = -8;
const SHOP_CM = 440;
const WHITE = 29;
const CONCRETE = 20;
const QUAD = [0, 1, 2, 0, 2, 3];
/** Benih yang menghasilkan minimarket yang sama di semua SPBU. */
const SHOP_SEED = 2;

type Corner = readonly [x: number, y: number, z: number];

function withFace(
  mesh: DecodedMesh,
  corners: readonly Corner[],
  normal: Corner,
  tint: number,
  facade: readonly number[],
): DecodedMesh {
  const base = mesh.tint.length;
  const index = Uint32Array.from([...mesh.index, ...QUAD.map((i) => base + i)]);
  return {
    ...mesh,
    position: Int16Array.from([...mesh.position, ...corners.flat().map(Math.round)]),
    normal: Int8Array.from([...mesh.normal, ...corners.flatMap(() => [...normal.map((n) => n * 127), 0])]),
    tint: Uint8Array.from([...mesh.tint, ...corners.map(() => tint)]),
    facade: mesh.facade && Uint16Array.from([...mesh.facade, ...facade]),
    index,
  };
}

/** Sudut denah dalam sentimeter dari pusat chunk, berlawanan jarum jam mulai dari kiri depan. */
function ringOf(site: Site, { u, v }: Plot, center: readonly [number, number]): Array<[number, number]> {
  return [
    [v[1], u[1]],
    [v[0], u[1]],
    [v[0], u[0]],
    [v[1], u[0]],
  ].map(([ahead, left]) => {
    const [x, y] = fromSite(site, ahead!, -left!);
    return [(x - center[0]) * 100, (y - center[1]) * 100];
  });
}

/** Minimarket SPBU memakai dinding yang sama dengan minimarket kota, jadi papannya ikut terpasang. */
export function addStationShop(
  chunk: DecodedChunk,
  site: Site,
  center: readonly [number, number],
): DecodedChunk {
  const ring = ringOf(site, STATION.shop, center);
  const edit =
    (layer: DecodedMesh['layer'], change: (mesh: DecodedMesh) => DecodedMesh) => (mesh: DecodedMesh) =>
      mesh.layer === layer ? change(mesh) : mesh;
  const addWalls = (mesh: DecodedMesh) =>
    ring.reduce((made, a, i) => {
      const b = ring[(i + 1) % 4]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const side: WallStyle['side'] = i === 3 ? 'front' : 'blind';
      const style = packStyle({ kind: 'minimart', side, seed: SHOP_SEED });
      const corners: Corner[] = [
        [...a, FLOOR_CM],
        [...b, FLOOR_CM],
        [...b, SHOP_CM],
        [...a, SHOP_CM],
      ];
      const normal: Corner = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length, 0];
      return withFace(
        made,
        corners,
        normal,
        WHITE,
        [0, length / 10, length / 10, 0].flatMap((at) => [at, style]),
      );
    }, mesh);
  const addRoof = (mesh: DecodedMesh) =>
    withFace(
      mesh,
      ring.map((p): Corner => [...p, SHOP_CM]),
      [0, 0, 1],
      CONCRETE,
      [],
    );
  return { ...chunk, meshes: chunk.meshes.map(edit('building', addWalls)).map(edit('roof', addRoof)) };
}
