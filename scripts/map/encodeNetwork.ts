import { type ColliderHeader, type GraphHeader, MAP_FORMAT_VERSION } from '../../src/world/mapFormat';
import type { Wall } from './colliders';
import { BufferWriter } from './encodeChunk';
import type { Point } from './project';
import type { Deck } from './river';
import type { RoadGraph } from './roads';
import type { PlacedSignal } from './signals';
import type { FlatArea } from './water';

export function encodeGraph(graph: RoadGraph, signals: readonly PlacedSignal[]): Uint8Array {
  const writer = new BufferWriter();
  const nodeIds = [...graph.nodes.keys()];
  const position = new Map(nodeIds.map((id, i) => [id, i]));
  const edgeAt = new Map(graph.edges.map((edge, i) => [edge, i]));
  const header: GraphHeader = {
    version: MAP_FORMAT_VERSION,
    nodeIds,
    nodes: writer.add(Float32Array.from([...graph.nodes.values()].flat())),
    edges: graph.edges.map(({ from, to, name, cls, width, lanes, oneway, bridge, points }) => ({
      from: position.get(from)!,
      to: position.get(to)!,
      name,
      cls,
      width,
      lanes,
      oneway,
      bridge,
      points: writer.add(Float32Array.from(points.flat())),
    })),
    signals: signals.map(({ phases, approaches }) => ({
      phases,
      approaches: approaches.map(({ edge, atEnd, phase, stopAlongM, pole }) => ({
        edge: edgeAt.get(edge)!,
        atEnd,
        phase,
        stopAlongM,
        pole,
      })),
    })),
  };
  return writer.encode(header);
}

export interface Barriers {
  walls: readonly Wall[];
  seams: ReadonlyMap<string, readonly Wall[]>;
  water: readonly FlatArea[];
  decks: readonly Deck[];
}

export function encodeColliders({ walls, seams, water, decks }: Barriers): Uint8Array {
  const writer = new BufferWriter();
  const pack = (list: readonly Wall[]) => writer.add(Float32Array.from(list.flat(2)));
  const packRing = (ring: readonly Point[]) => writer.add(Float32Array.from(ring.flat()));
  const header: ColliderHeader = {
    version: MAP_FORMAT_VERSION,
    walls: pack(walls),
    seams: [...seams].map(([neighbor, list]) => ({ neighbor, walls: pack(list) })),
    river: water.flatMap(({ rings }) => rings.map(packRing)),
    decks: decks.map(({ area }) => packRing(area.rings[0]!)),
  };
  return writer.encode(header);
}
