import { type Gspl, openGspl } from './decodeChunk';
import type { BufferRef } from './mapFormat';
import { fetchBytes } from './mapLoader';

/** Sama dengan `FORMAT_VERSION` di `scripts/models/kit.py`. */
const MODEL_FORMAT_VERSION = 2;
const MODELS_URL = '/models/props.gspl';

interface ModelHeader {
  version: number;
  models: Array<{ name: string } & Record<'position' | 'normal' | 'color' | 'index', BufferRef>>;
}

/** Bentuk buatan Blender. Letak dalam milimeter dan sumbunya sama dengan sim. */
export interface BakedModel {
  position: Int16Array;
  /** Arah, lalu setipis apa lembarnya: 0 padat, 127 kelopak yang ditembus cahaya. */
  normal: Int8Array;
  /** Merah, hijau, biru (sRGB), lalu terang di malam hari. */
  color: Uint8Array;
  index: Uint16Array;
}

/** Semua model benda jalan, menurut jenis dan nomor bentuknya. */
export async function loadModels(): Promise<Map<string, BakedModel>> {
  const { header, bytes, dataStart }: Gspl<ModelHeader> = await openGspl(
    await fetchBytes(MODELS_URL),
    MODEL_FORMAT_VERSION,
  );
  const at = (ref: BufferRef) => [bytes, dataStart + ref.offset, ref.count] as const;
  return new Map(
    header.models.map(({ name, position, normal, color, index }) => [
      name,
      {
        position: new Int16Array(...at(position)),
        normal: new Int8Array(...at(normal)),
        color: new Uint8Array(...at(color)),
        index: new Uint16Array(...at(index)),
      },
    ]),
  );
}
