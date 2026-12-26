import { gzipSync } from 'node:zlib';
import { BUMP_KINDS } from '../../src/sim/roughRoad';
import { type BufferRef, type ChunkHeader, MAP_FORMAT_VERSION, PROP_SCALE } from '../../src/world/mapFormat';
import { SIGN_MOUNTS } from '../../src/world/signFormat';
import type { ChunkDraft } from './chunkMeshes';

const align = (bytes: number) => Math.ceil(bytes / 4) * 4;
const CM_PER_M = 100;
const INT16_MAX = 32767;

export class BufferWriter {
  private readonly parts: Uint8Array[] = [];
  private size = 0;

  add(values: Int16Array | Int8Array | Uint8Array | Uint16Array | Uint32Array | Float32Array): BufferRef {
    const ref = { offset: this.size, count: values.length };
    const padded = new Uint8Array(align(values.byteLength));
    padded.set(new Uint8Array(values.buffer, values.byteOffset, values.byteLength));
    this.parts.push(padded);
    this.size += padded.length;
    return ref;
  }

  encode(header: object): Uint8Array {
    const json = new TextEncoder().encode(JSON.stringify(header));
    const start = align(4 + json.length);
    const file = new Uint8Array(start + this.size);
    new DataView(file.buffer).setUint32(0, json.length, true);
    file.set(json, 4);
    let offset = start;
    for (const part of this.parts) {
      file.set(part, offset);
      offset += part.length;
    }
    return gzipSync(file, { level: 9 });
  }
}

function toCentimetres(metres: readonly number[]): Int16Array {
  return Int16Array.from(metres, (value) => {
    const cm = Math.round(value * CM_PER_M);
    if (!(Math.abs(cm) <= INT16_MAX)) throw new Error(`Titik ${value} m di luar jangkauan Int16`);
    return cm;
  });
}

/** Letak dan radius dalam sentimeter, arah dalam seperseratus radian. Ciri memakai bit yang sama, tanpa tanda. */
const packDecks = ({ decks }: ChunkDraft) =>
  Int16Array.from(
    decks.flatMap(({ at, radius, yaw, style, tint }) => [
      ...toCentimetres([...at, radius, yaw]),
      Int16Array.of(style)[0]!,
      tint,
    ]),
  );

/** Arah dibawa ke -180 sampai 180 derajat supaya muat. */
const packSigns = ({ signs }: ChunkDraft) =>
  Int16Array.from(
    signs.flatMap(({ x, y, z, yaw, width, height, art, mount, poleAside }) => [
      ...toCentimetres([x, y, z, Math.atan2(Math.sin(yaw), Math.cos(yaw)), width, height]),
      art,
      SIGN_MOUNTS.indexOf(mount),
      ...toCentimetres([poleAside]),
    ]),
  );

const packBumps = ({ bumps }: ChunkDraft) =>
  Int16Array.from(
    bumps.flatMap(({ x, y, yaw, halfLengthM, halfWidthM, kind }) => [
      ...toCentimetres([x, y, Math.atan2(Math.sin(yaw), Math.cos(yaw)), halfLengthM, halfWidthM]),
      BUMP_KINDS.indexOf(kind),
    ]),
  );

/** Arah dibawa ke -180 sampai 180 derajat supaya muat. */
const packProps = (values: readonly number[]) =>
  Int16Array.from(values, (value, i) => {
    const field = i % PROP_SCALE.length;
    const plain = field === 2 ? Math.atan2(Math.sin(value), Math.cos(value)) : value;
    const packed = Math.round(plain * PROP_SCALE[field]!);
    if (!(Math.abs(packed) <= INT16_MAX)) throw new Error(`Benda di ${value} m di luar jangkauan Int16`);
    return packed;
  });

export function encodeChunk(draft: ChunkDraft): Uint8Array {
  const writer = new BufferWriter();
  const meshes = [...draft.layers].map(([layer, mesh]) => ({
    layer,
    position: writer.add(toCentimetres(mesh.position)),
    normal: writer.add(Int8Array.from(mesh.normal, (n) => Math.round(n * 127))),
    tint: writer.add(Uint8Array.from(mesh.tint)),
    facade: mesh.facade.length > 0 ? writer.add(Uint16Array.from(mesh.facade)) : null,
    way: mesh.way.length > 0 ? writer.add(Uint16Array.from(mesh.way)) : null,
    index: writer.add(Uint32Array.from(mesh.index)),
  }));
  const props = [...draft.props.values()].map(({ kind, form, values }) => ({
    kind,
    form,
    instances: writer.add(packProps(values)),
  }));
  const { cx, cy } = draft;
  const decks = writer.add(packDecks(draft));
  const signs = writer.add(packSigns(draft));
  const bumps = writer.add(packBumps(draft));
  const header: ChunkHeader = { version: MAP_FORMAT_VERSION, cx, cy, meshes, props, decks, signs, bumps };
  return writer.encode(header);
}
