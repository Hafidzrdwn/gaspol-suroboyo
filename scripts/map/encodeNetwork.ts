import { type ColliderHeader, type GraphHeader, MAP_FORMAT_VERSION } from '../../src/world/mapFormat';
import type { Wall } from './colliders';
import { BufferWriter } from './encodeChunk';
import type { RoadGraph } from './roads';
import type { PlacedSignal } from './signals';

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

export function encodeColliders(
  walls: readonly Wall[],
  seams: ReadonlyMap<string, readonly Wall[]>,
): Uint8Array {
  const writer = new BufferWriter();
  const pack = (list: readonly Wall[]) => writer.add(Float32Array.from(list.flat(2)));
  const header: ColliderHeader = {
    version: MAP_FORMAT_VERSION,
    walls: pack(walls),
    seams: [...seams].map(([neighbor, list]) => ({ neighbor, walls: pack(list) })),
  };
  return writer.encode(header);
}
