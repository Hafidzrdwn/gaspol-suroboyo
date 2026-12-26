import type { Bump } from '../../src/sim/roughRoad';
import { chunkCenter, chunkCoord, type MeshLayer, type PropKind } from '../../src/world/mapFormat';
import { LATERAL_ZERO } from '../../src/world/roadTraits';
import type { Sign } from '../../src/world/signFormat';
import type { Point } from './project';

export type Vec3 = readonly [x: number, y: number, z: number];

export interface MeshDraft {
  position: number[];
  normal: number[];
  tint: number[];
  facade: number[];
  way: number[];
  index: number[];
}

/** Atap datar tempat tandon, AC, dan antena berdiri. `radius` jarak ke tepi terdekat. */
export interface DeckDraft {
  at: Vec3;
  radius: number;
  yaw: number;
  style: number;
  tint: number;
}

export interface PropDraft {
  kind: PropKind;
  form: number;
  values: number[];
}

export interface ChunkDraft {
  cx: number;
  cy: number;
  layers: Map<MeshLayer, MeshDraft>;
  props: Map<string, PropDraft>;
  decks: DeckDraft[];
  signs: Sign[];
  bumps: Bump[];
}

export interface Face {
  layer: MeshLayer;
  vertices: readonly Vec3[];
  index: readonly number[];
  normal: Vec3;
  tint: number;
  /** Jarak sepanjang dinding (dm) tiap titik dan ciri dari `packStyle`. */
  facade?: { along: readonly number[]; style: number };
  /** Empat angka per titik untuk jalan, trotoar, dan kerb. */
  way?: readonly number[];
}

const WAY_LAYERS: ReadonlySet<MeshLayer> = new Set(['road', 'sidewalk', 'kerb']);
const UP: Vec3 = [0, 0, 1];
const QUAD = [0, 1, 2, 0, 2, 3];

export class ChunkMeshes {
  readonly chunks = new Map<string, ChunkDraft>();

  chunkAt([x, y]: Point): ChunkDraft {
    const cx = chunkCoord(x);
    const cy = chunkCoord(y);
    const found = this.chunks.get(`${cx},${cy}`);
    if (found) return found;
    const chunk: ChunkDraft = {
      cx,
      cy,
      layers: new Map(),
      props: new Map(),
      decks: [],
      signs: [],
      bumps: [],
    };
    this.chunks.set(`${cx},${cy}`, chunk);
    return chunk;
  }

  /** `anchor` menentukan chunk pemilik, biasanya titik tengah objek. */
  addFace(anchor: Point, face: Face): void {
    const chunk = this.chunkAt(anchor);
    let mesh = chunk.layers.get(face.layer);
    if (!mesh) {
      mesh = { position: [], normal: [], tint: [], facade: [], way: [], index: [] };
      chunk.layers.set(face.layer, mesh);
    }
    const base = mesh.tint.length;
    face.vertices.forEach(([x, y, z], i) => {
      mesh.position.push(x - chunkCenter(chunk.cx), y - chunkCenter(chunk.cy), z);
      mesh.normal.push(...face.normal, 0);
      mesh.tint.push(face.tint);
      if (face.layer === 'building') mesh.facade.push(face.facade?.along[i] ?? 0, face.facade?.style ?? 0);
    });
    if (WAY_LAYERS.has(face.layer)) {
      mesh.way.push(...(face.way ?? face.vertices.flatMap(() => [LATERAL_ZERO, 0, 0, 0])));
    }
    for (const i of face.index) mesh.index.push(base + i);
  }

  /** Bidang datar segi empat berlawanan jarum jam. */
  addFlatQuad(
    layer: MeshLayer,
    corners: readonly Point[],
    z: number,
    tint: number,
    way?: readonly number[],
  ): void {
    const center: Point = [
      corners.reduce((sum, [x]) => sum + x, 0) / corners.length,
      corners.reduce((sum, [, y]) => sum + y, 0) / corners.length,
    ];
    this.addFlat(center, layer, corners, QUAD, z, tint, way);
  }

  addFlat(
    anchor: Point,
    layer: MeshLayer,
    points: readonly Point[],
    index: readonly number[],
    z: number,
    tint: number,
    way?: readonly number[],
  ): void {
    const vertices = points.map(([x, y]): Vec3 => [x, y, z]);
    this.addFace(anchor, { layer, vertices, index, normal: UP, tint, way });
  }

  addDeck(anchor: Point, deck: DeckDraft): void {
    const chunk = this.chunkAt(anchor);
    const [x, y, z] = deck.at;
    chunk.decks.push({ ...deck, at: [x - chunkCenter(chunk.cx), y - chunkCenter(chunk.cy), z] });
  }

  addSign(sign: Sign): void {
    const chunk = this.chunkAt([sign.x, sign.y]);
    chunk.signs.push({ ...sign, x: sign.x - chunkCenter(chunk.cx), y: sign.y - chunkCenter(chunk.cy) });
  }

  addBump(bump: Bump): void {
    const chunk = this.chunkAt([bump.x, bump.y]);
    chunk.bumps.push({ ...bump, x: bump.x - chunkCenter(chunk.cx), y: bump.y - chunkCenter(chunk.cy) });
  }

  addProp({ kind, form }: Omit<PropDraft, 'values'>, [x, y]: Point, yaw: number, scale: number): void {
    const chunk = this.chunkAt([x, y]);
    const key = `${kind}/${form}`;
    const draft = chunk.props.get(key) ?? { kind, form, values: [] };
    draft.values.push(x - chunkCenter(chunk.cx), y - chunkCenter(chunk.cy), yaw, scale);
    chunk.props.set(key, draft);
  }
}

export const QUAD_INDEX: readonly number[] = QUAD;
