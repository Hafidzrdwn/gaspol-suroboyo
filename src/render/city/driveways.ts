import type { DecodedMesh } from '../../world/decodeChunk';

const PROBE_CM = 50;
const CORNERS = [0, 1, 2, 3] as const;

type Open = (x: number, y: number) => boolean;

/** Bagian 0 sampai 1 dari sisi panjang bidang yang tidak terkena jalan masuk. */
function closedParts(at: (share: number) => boolean, lengthCm: number): Array<[from: number, to: number]> {
  const steps = Math.max(1, Math.ceil(lengthCm / PROBE_CM));
  const parts: Array<[number, number]> = [];
  for (let i = 0; i < steps; i++) {
    if (at((i + 0.5) / steps)) continue;
    const last = parts.at(-1);
    if (last && last[1] === i / steps) last[1] = (i + 1) / steps;
    else parts.push([i / steps, (i + 1) / steps]);
  }
  return parts;
}

/** Nilai di sisi panjang bidang, untuk satu sudutnya. */
function mix(data: ArrayLike<number>, size: number, base: number, corner: number, share: number): number[] {
  const [from, to] = corner < 2 ? [base, base + 1] : [base + 3, base + 2];
  return Array.from({ length: size }, (_, n) => {
    const start = data[from * size + n]!;
    return Math.round(start + (data[to * size + n]! - start) * share);
  });
}

/**
 * Memotong trotoar yang ditinggikan di jalan masuk SPBU dan bengkel.
 * Trotoar rata di bawahnya tetap ada. `isOpen` menerima sentimeter dari pusat chunk.
 */
export function openDriveways(mesh: DecodedMesh, isOpen: Open): DecodedMesh {
  const { position, way } = mesh;
  if (!way) return mesh;
  const index = [...mesh.index];
  const added = {
    position: [] as number[],
    normal: [] as number[],
    tint: [] as number[],
    way: [] as number[],
  };
  for (let k = 0; k + 5 < mesh.index.length; k += 6) {
    const base = mesh.index[k]!;
    const isRaised = CORNERS.some((corner) => (position[(base + corner) * 3 + 2] ?? 0) > 0);
    if (!isRaised) continue;
    const middle = (share: number) => {
      const [near, far] = [mix(position, 3, base, 0, share), mix(position, 3, base, 3, share)];
      return isOpen((near[0]! + far[0]!) / 2, (near[1]! + far[1]!) / 2);
    };
    const [start, end] = [mix(position, 3, base, 0, 0), mix(position, 3, base, 0, 1)];
    const parts = closedParts(middle, Math.hypot(end[0]! - start[0]!, end[1]! - start[1]!));
    if (parts.length === 1 && parts[0]![0] === 0 && parts[0]![1] === 1) continue;
    const order = [...mesh.index.slice(k, k + 6)].map((v) => v - base);
    index.fill(base, k, k + 6);
    for (const [from, to] of parts) {
      const first = mesh.tint.length + added.tint.length;
      for (const corner of CORNERS) {
        const share = corner === 1 || corner === 2 ? to : from;
        added.position.push(...mix(position, 3, base, corner, share));
        added.way.push(...mix(way, 4, base, corner, share));
        added.normal.push(...mesh.normal.slice(base * 4, base * 4 + 4));
        added.tint.push(mesh.tint[base]!);
      }
      index.push(...order.map((v) => first + v));
    }
  }
  return {
    ...mesh,
    position: Int16Array.from([...position, ...added.position]),
    normal: Int8Array.from([...mesh.normal, ...added.normal]),
    tint: Uint8Array.from([...mesh.tint, ...added.tint]),
    way: Uint16Array.from([...way, ...added.way]),
    index: Uint32Array.from(index),
  };
}
