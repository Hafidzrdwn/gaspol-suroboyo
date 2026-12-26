import {
  type BufferRef,
  type ChunkHeader,
  MAP_FORMAT_VERSION,
  type MeshLayer,
  PROP_SCALE,
  type PropKind,
} from './mapFormat';

export interface Gspl<Header> {
  header: Header;
  bytes: ArrayBuffer;
  dataStart: number;
}

export interface DecodedMesh {
  layer: MeshLayer;
  position: Int16Array;
  normal: Int8Array;
  tint: Uint8Array;
  facade: Uint16Array | null;
  way: Uint16Array | null;
  index: Uint32Array;
}

export interface DecodedProps {
  kind: PropKind;
  form: number;
  instances: Float32Array;
}

export interface DecodedChunk {
  cx: number;
  cy: number;
  meshes: DecodedMesh[];
  props: DecodedProps[];
  decks: Int16Array;
  signs: Int16Array;
  bumps: Int16Array;
}

const LENGTH_BYTES = 4;

export async function openGspl<Header extends { version: number }>(
  compressed: BlobPart,
  version = MAP_FORMAT_VERSION,
): Promise<Gspl<Header>> {
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes = await new Response(stream).arrayBuffer();
  const headerLength = new DataView(bytes).getUint32(0, true);
  const text = new TextDecoder().decode(new Uint8Array(bytes, LENGTH_BYTES, headerLength));
  const header = JSON.parse(text) as Header;
  if (header.version !== version) {
    throw new Error(`Format berkas versi ${header.version}, yang didukung ${version}`);
  }
  const dataStart = Math.ceil((LENGTH_BYTES + headerLength) / 4) * 4;
  return { header, bytes, dataStart };
}

export const readFloats = ({ bytes, dataStart }: Gspl<unknown>, ref: BufferRef) =>
  new Float32Array(bytes, dataStart + ref.offset, ref.count);

export async function decodeChunk(compressed: BlobPart): Promise<DecodedChunk> {
  const file = await openGspl<ChunkHeader>(compressed);
  const { header, bytes, dataStart } = file;
  const at = (ref: BufferRef) => [bytes, dataStart + ref.offset, ref.count] as const;
  return {
    cx: header.cx,
    cy: header.cy,
    meshes: header.meshes.map((mesh) => ({
      layer: mesh.layer,
      position: new Int16Array(...at(mesh.position)),
      normal: new Int8Array(...at(mesh.normal)),
      tint: new Uint8Array(...at(mesh.tint)),
      facade: mesh.facade && new Uint16Array(...at(mesh.facade)),
      way: mesh.way && new Uint16Array(...at(mesh.way)),
      index: new Uint32Array(...at(mesh.index)),
    })),
    props: header.props.map(({ kind, form, instances }) => ({
      kind,
      form,
      instances: Float32Array.from(
        new Int16Array(...at(instances)),
        (value, i) => value / PROP_SCALE[i % PROP_SCALE.length]!,
      ),
    })),
    decks: new Int16Array(...at(header.decks)),
    signs: new Int16Array(...at(header.signs)),
    bumps: new Int16Array(...at(header.bumps)),
  };
}
