import { type DecodedChunk, type DecodedProps, decodeChunk } from '../../world/decodeChunk';
import { CHUNK_SIZE_M, chunkCenter } from '../../world/mapFormat';
import { fromSite, isInSite, type Site } from '../../world/placeSites';
import { SIGN_FIELDS } from '../../world/signFormat';
import { SITE_LAYOUTS } from '../../world/siteLayout';
import { CROWN_M, isTreeKind } from '../../world/treeKinds';
import { type ChunkCover, coverOf } from './chunkCover';
import type { ChunkRequest } from './chunkReader';
import { openDriveways } from './driveways';
import { type PackedChunk, packChunk } from './packChunk';
import { addStationShop } from './siteShops';

/** Lebar papan yang masih bisa menembus kanopi SPBU. */
const SIGN_REACH_M = 2;
/** Jarak bebas tiang dan benda kecil dari SPBU dan bengkel. */
const PROP_REACH_M = 1.8;
/** Muka kerb tepat di garis depan petak, jadi tanpa kelebihan ini sebagian potongannya tertinggal. */
const KERB_REACH_M = 0.4;

/** Isi chunk yang tinggal dikirim ke GPU. */
export interface ReadyChunk {
  cx: number;
  cy: number;
  mesh: PackedChunk;
  cover: ChunkCover;
  props: DecodedProps[];
  bumps: Int16Array;
}

/** Papan di atas petak SPBU dan bengkel ikut hilang bersama tiangnya. */
const keepSigns = (signs: Int16Array, isOpen: (x: number, y: number) => boolean) =>
  signs.filter((_, i) => {
    const first = i - (i % SIGN_FIELDS);
    return !isOpen(signs[first]!, signs[first + 1]!);
  });

/** Trotoar tinggi dipotong di depan SPBU dan bengkel, dan benda di petaknya disingkirkan. */
function clearedFor(chunk: DecodedChunk, sites: readonly Site[]): DecodedChunk {
  const [cx, cy] = [chunkCenter(chunk.cx), chunkCenter(chunk.cy)];
  const near = sites.filter(({ x, y }) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) < CHUNK_SIZE_M);
  if (near.length === 0) return chunk;
  const isWithin = (x: number, y: number, reachM: number) =>
    near.some((site) => isInSite(site, cx + x, cy + y, reachM));
  const isOpen = (x: number, y: number) => isWithin(x / 100, y / 100, KERB_REACH_M);
  const signs = keepSigns(chunk.signs, (x, y) => isWithin(x / 100, y / 100, SIGN_REACH_M));
  const props = chunk.props.map(({ kind, form, instances }) => {
    // Tajuk pohon di luar petak masih bisa menembus kanopi.
    const reachM = isTreeKind(kind) ? CROWN_M[kind] : PROP_REACH_M;
    const kept = instances.filter((_, i) => {
      const first = i - (i % 4);
      return !isWithin(instances[first]!, instances[first + 1]!, reachM);
    });
    return { kind, form, instances: kept };
  });
  return { ...chunk, signs, props, meshes: chunk.meshes.map((mesh) => openDriveways(mesh, isOpen)) };
}

/** Motor yang mengantre dan kerucut di petak ini. */
const propsOf = (site: Site, [cx, cy]: readonly [number, number]): DecodedProps[] =>
  SITE_LAYOUTS[site.form].props.map(({ kind, form, u, v, turn }) => {
    const [x, y] = fromSite(site, v, -u);
    return { kind, form, instances: Float32Array.of(x - cx, y - cy, site.yaw + turn, 1) };
  });

export async function readyChunk({ bytes, key, sites }: ChunkRequest): Promise<ReadyChunk> {
  let chunk = clearedFor(await decodeChunk(bytes), sites);
  const { cx, cy, bumps } = chunk;
  const center = [chunkCenter(cx), chunkCenter(cy)] as const;
  // Dua petak bisa punya chunk dengan koordinat sama, jadi pemiliknya dicocokkan lewat nama berkas.
  const own = sites.filter((site) => site.chunk === key);
  for (const site of own) if (site.form === 'station') chunk = addStationShop(chunk, site, center);
  const props = [...chunk.props, ...own.flatMap((site) => propsOf(site, center))];
  const mesh = packChunk(chunk, own);
  return { cx, cy, props, bumps, mesh, cover: coverOf(chunk, mesh) };
}
